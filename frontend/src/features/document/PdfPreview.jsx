// 用 pdf.js 把 PDF 頁面畫到 canvas 上顯示。
//
// 為什麼不用 <iframe src="blob:...">：瀏覽器出於安全考量，
// 不會在 iframe 裡完整渲染內嵌的 PDF（只會給一個縮小版的「請另外開啟」提示卡，
// 而且卡片本身的按鈕在 iframe 裡常常連反應都沒有）。改成自己用 pdf.js 解析、
// 畫在 canvas 上，就不必依賴瀏覽器/公司政策決定的 PDF 外掛行為。

import { useEffect, useRef, useState } from "react";
import * as pdfjsLib from "pdfjs-dist";
import pdfWorkerSrc from "pdfjs-dist/build/pdf.worker.min.mjs?url";

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerSrc;

export const MIN_ZOOM = 25;
export const MAX_ZOOM = 300;
export const ZOOM_STEP = 10;

// 版面抖動（例如捲軸出現/消失）觸發 ResizeObserver 的頻率可以很誇張，
// 這裡先 debounce 再真正拿去重畫，不然每次抖動都要整份文件重新渲染一次
const RESIZE_DEBOUNCE_MS = 150;

// canvas 單邊像素上限：任何計算異常（scale 算出離譜的值）都不該讓瀏覽器
// 去配置超大張的 canvas，那很容易直接把分頁甚至瀏覽器記憶體吃爆當機
const MAX_CANVAS_DIMENSION = 4096;

export default function PdfPreview({ source, zoomPercent, onMetricsChange }) {
  const containerRef = useRef(null);
  const canvasRefs = useRef([]);
  const renderTasksRef = useRef([]);

  const [pdfDoc, setPdfDoc] = useState(null);
  const [pageCount, setPageCount] = useState(0);
  const [containerWidth, setContainerWidth] = useState(0);
  const [status, setStatus] = useState("loading");

  // 讀取檔案內容交給 pdf.js 解析成文件物件
  useEffect(() => {
    let cancelled = false;
    let loadingTask;

    setStatus("loading");
    setPdfDoc(null);
    setPageCount(0);

    (async () => {
      try {
        const buffer = await source.arrayBuffer();
        if (cancelled) return;

        const resourceBase = `${import.meta.env.BASE_URL}pdfjs/`;
        loadingTask = pdfjsLib.getDocument({
          data: buffer,
          cMapUrl: `${resourceBase}cmaps/`,
          cMapPacked: true,
          standardFontDataUrl: `${resourceBase}standard_fonts/`,
          wasmUrl: `${resourceBase}wasm/`,
          iccUrl: `${resourceBase}iccs/`,
        });
        const doc = await loadingTask.promise;

        if (cancelled) return;

        setPdfDoc(doc);
        setPageCount(doc.numPages);
        setStatus("ready");
      } catch {
        if (!cancelled) setStatus("error");
      }
    })();

    return () => {
      cancelled = true;
      // PDF resources belong to the loading task; PDFDocumentProxy has no destroy().
      loadingTask?.destroy().catch((error) => {
        console.error("Failed to release PDF preview", error);
      });
    };
  }, [source]);

  // 監看容器寬度：縮放要跟著版面走，視窗大小改變也要重算
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    let debounceTimer = null;

    const observer = new ResizeObserver((entries) => {
      const width = entries[0]?.contentRect.width;
      if (!width) return;

      // debounce：版面抖動（例如捲軸出現/消失）可能連續觸發很多次，
      // 只用最後一次的寬度，避免每次抖動都整份文件重新渲染一次
      clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => {
        setContainerWidth((current) => (Math.abs(current - width) < 1 ? current : width));
      }, RESIZE_DEBOUNCE_MS);
    });

    observer.observe(el);
    return () => {
      clearTimeout(debounceTimer);
      observer.disconnect();
    };
  }, []);

  // 依目前縮放比例，把每一頁畫到各自的 canvas 上
  useEffect(() => {
    if (!pdfDoc || !containerWidth || pageCount === 0) return;

    let cancelled = false;
    const dpr = window.devicePixelRatio || 1;

    renderTasksRef.current.forEach((task) => task?.cancel());
    renderTasksRef.current = [];

    (async () => {
      for (let pageNumber = 1; pageNumber <= pageCount; pageNumber += 1) {
        if (cancelled) return;

        const canvas = canvasRefs.current[pageNumber - 1];
        if (!canvas) continue;

        const page = await pdfDoc.getPage(pageNumber);
        if (cancelled) return;

        const baseViewport = page.getViewport({ scale: 1 });
        const fitScale = containerWidth / baseViewport.width;
        let scale = fitScale * (zoomPercent / 100) * dpr;

        if (!Number.isFinite(scale) || scale <= 0) {
          continue;
        }

        // 「適合畫面」要同時考慮頁面高度，只有畫面寬度不夠用，
        // 所以把第一頁的原始尺寸跟目前量到的容器寬度回報給上層去算。
        if (pageNumber === 1) {
          onMetricsChange?.({
            containerWidth,
            pageWidth: baseViewport.width,
            pageHeight: baseViewport.height,
          });
        }

        // 保險上限：不管前面算出什麼 scale，渲染出來的 canvas 都不能超過這個尺寸
        const longestSide = Math.max(baseViewport.width, baseViewport.height) * scale;
        if (longestSide > MAX_CANVAS_DIMENSION) {
          scale *= MAX_CANVAS_DIMENSION / longestSide;
        }

        const viewport = page.getViewport({ scale });

        canvas.width = viewport.width;
        canvas.height = viewport.height;
        canvas.style.width = `${viewport.width / dpr}px`;
        canvas.style.height = `${viewport.height / dpr}px`;

        const renderTask = page.render({
          canvasContext: canvas.getContext("2d"),
          viewport,
        });
        renderTasksRef.current[pageNumber - 1] = renderTask;

        try {
          await renderTask.promise;
        } catch (error) {
          if (error?.name !== "RenderingCancelledException") throw error;
        }
      }
    })().catch((error) => {
      if (!cancelled && error?.name !== "RenderingCancelledException") {
        setStatus("error");
      }
    });

    return () => {
      cancelled = true;
      renderTasksRef.current.forEach((task) => task?.cancel());
      renderTasksRef.current = [];
    };
  }, [pdfDoc, pageCount, containerWidth, zoomPercent]);

  if (status === "error") {
    return <div className="pdf-preview-status">文件無法載入，請確認檔案未損毀</div>;
  }

  return (
    <div ref={containerRef} className="pdf-preview">
      {status === "loading" && <div className="pdf-preview-status">文件載入中…</div>}
      {Array.from({ length: pageCount }, (_, index) => (
        <canvas
          key={index}
          ref={(el) => {
            canvasRefs.current[index] = el;
          }}
          className="pdf-preview-page"
        />
      ))}
    </div>
  );
}
