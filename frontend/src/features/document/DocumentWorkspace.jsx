// 中央「文件預覽 / 上傳工作區」：整頁唯一的上傳入口，
// 也是「開始辨識」按鈕所在的地方。
//
// 流程：上傳文件 → （工具列）設定辨識欄位 → 開始辨識 → （右側）查看結果。
// 上傳與預覽合併在同一張卡片裡：沒有檔案時顯示 UploadState，
// 選好檔案後自動切成預覽，不再有第二個上傳入口。

import { useEffect, useRef, useState } from "react";

import Icon from "../../components/Icon.jsx";
import { isAllowedFile } from "../upload/fileTypes.js";

import UploadState from "./UploadState.jsx";
import PreviewToolbar from "./PreviewToolbar.jsx";
import PdfPreview, { MIN_ZOOM, MAX_ZOOM, ZOOM_STEP } from "./PdfPreview.jsx";

// PDF 用 PdfPreview（pdf.js）顯示，圖片用 img，所以要先分辨
function isPdf(file) {
  return (
    file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf")
  );
}

// 副檔名對應 MIME type：不能只信任 file.type，有些作業系統（尤其 Linux）
// 的 MIME 資料庫沒登記這些副檔名時，瀏覽器會回傳空字串，
// 這樣做出來的 blob URL 瀏覽器會判斷成不明檔案，PDF/圖片就不會內嵌顯示，
// 而是跳出「開啟」的下載提示。
const EXTENSION_MIME_TYPES = {
  pdf: "application/pdf",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
};

// 對應 app.css 裡 .preview-container 的 padding，算「適合畫面」高度要扣掉
const PREVIEW_CONTAINER_PADDING = 20;

function resolveMimeType(file) {
  const extension = file.name.split(".").pop()?.toLowerCase();
  return EXTENSION_MIME_TYPES[extension] || file.type || "application/octet-stream";
}

export default function DocumentWorkspace({
  file,
  onFileSelected,
  message,
  isExtracting,
  uploadLocked,
}) {
  const inputRef = useRef(null);

  // 可以捲動預覽的外層容器，量它的高度才知道「適合畫面」要縮多小才看得到整頁
  const previewContainerRef = useRef(null);

  // 錯誤訊息：格式不支援時顯示
  const [dropError, setDropError] = useState("");

  // 檔案正被拖到工作區上面時為 true，用來換框線顏色
  const [isDragOver, setIsDragOver] = useState(false);

  // 瀏覽器幫這個檔案產生的臨時網址，長得像 blob:http://...（只有圖片會用到，PDF 交給 PdfPreview 自己讀檔）
  const [previewUrl, setPreviewUrl] = useState(null);

  // PDF 預覽的縮放百分比，100% 等於「適合畫面寬度」
  const [zoomPercent, setZoomPercent] = useState(100);

  // PdfPreview 回報的量測結果：目前容器寬度、頁面原始寬高（scale=1）
  const [pdfMetrics, setPdfMetrics] = useState(null);

  // 瀏覽器預設會直接開啟被放進來的檔案並跳走，所以整頁的拖放預設行為都要先擋掉
  useEffect(() => {
    function preventDefault(event) {
      event.preventDefault();
    }

    window.addEventListener("dragover", preventDefault);
    window.addEventListener("drop", preventDefault);

    return () => {
      window.removeEventListener("dragover", preventDefault);
      window.removeEventListener("drop", preventDefault);
    };
  }, []);

  useEffect(() => {
    setDropError("");
    setZoomPercent(100);
    setPdfMetrics(null);

    if (!file || isPdf(file)) {
      setPreviewUrl(null);
      return;
    }

    const mimeType = resolveMimeType(file);
    const previewSource =
      file.type === mimeType ? file : new Blob([file], { type: mimeType });
    const objectUrl = URL.createObjectURL(previewSource);
    setPreviewUrl(objectUrl);

    // 換檔案或離開時要把臨時網址收回來，不然會一直佔記憶體
    return () => URL.revokeObjectURL(objectUrl);
  }, [file]);

  function handleZoomIn() {
    setZoomPercent((current) => Math.min(MAX_ZOOM, current + ZOOM_STEP));
  }

  function handleZoomOut() {
    setZoomPercent((current) => Math.max(MIN_ZOOM, current - ZOOM_STEP));
  }

  function handleFit() {
    const viewportEl = previewContainerRef.current;

    // 圖片的 100% 就是「寬度填滿容器」，直接回到 100% 即可；
    // PDF 要另外算，因為它的 100% 是以頁面原始寬度為基準。
    // file 為 null 的守衛不能省：換檔與重新上傳都會讓它先變成 null。
    if (!file || !isPdf(file)) {
      setZoomPercent(100);
      return;
    }

    if (!viewportEl || !pdfMetrics?.containerWidth || !pdfMetrics?.pageWidth || !pdfMetrics?.pageHeight) {
      setZoomPercent(100);
      return;
    }

    const { containerWidth, pageWidth, pageHeight } = pdfMetrics;

    // .preview-container 上下各有 20px padding（見 app.css），扣掉才是實際可視高度
    const availableHeight = viewportEl.clientHeight - PREVIEW_CONTAINER_PADDING * 2;

    const widthRatio = containerWidth / pageWidth; // 縮放 100% 對應的基準（等寬）
    const heightRatio = availableHeight / pageHeight;
    const fitRatio = Math.min(widthRatio, heightRatio);

    const percent = Math.round((fitRatio / widthRatio) * 100);
    setZoomPercent(Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, percent)));
  }

  // 不管是用點的還是用拖的，選到檔案後都走這裡
  function selectFile(candidate) {
    if (isExtracting || uploadLocked || !candidate) {
      return;
    }

    if (!isAllowedFile(candidate)) {
      setDropError("僅支援 PDF、PNG、JPG、JPEG 格式。");
      return;
    }

    setDropError("");
    onFileSelected(candidate);
  }

  function openPicker() {
    if (isExtracting || uploadLocked) return;
    inputRef.current?.click();
  }

  function handleFileChange(event) {
    selectFile(event.target.files[0]);

    // 清掉 input 的值，這樣連續選同一個檔案也會再觸發一次
    event.target.value = "";
  }

  function handleDrop(event) {
    event.preventDefault();
    setIsDragOver(false);
    selectFile(event.dataTransfer.files[0]);
  }

  // 只顯示失敗訊息。「正在上傳／正在辨識／辨識完成」這幾句沒有資訊量——
  // 開始辨識按鈕本身已經轉成「辨識中…」加轉圈，結果也會直接出現在右側。
  const errorMessage = message.startsWith("辨識失敗") ? message : "";

  return (
    <section className="preview-panel workspace-card">
      <div className="preview-header">
        <div className="preview-heading">
          <h2 className="section-title">
            <Icon name="document" />
            文件上傳 / 文件預覽
          </h2>
          <p className="section-description">
            {file
              ? "已選擇文件，確認無誤後即可開始辨識"
              : "上傳文件後即可開始辨識"}
          </p>
        </div>

      </div>

      {file && (
        <div className="preview-toolbar-row">
          <span className="preview-file" title={file.name}>
            {file.name}
          </span>
          <PreviewToolbar
            zoomPercent={zoomPercent}
            onZoomIn={handleZoomIn}
            onZoomOut={handleZoomOut}
            onFit={handleFit}
            canZoomIn={zoomPercent < MAX_ZOOM}
            canZoomOut={zoomPercent > MIN_ZOOM}
          />
        </div>
      )}

      {/* 真正的檔案選擇器，CSS 把它藏起來了，只靠上傳框或「更換文件」去點它 */}
      <input
        ref={inputRef}
        id="documentFile"
        className="file-input"
        type="file"
        accept=".pdf,.png,.jpg,.jpeg"
        disabled={isExtracting || uploadLocked}
        onChange={handleFileChange}
      />

      <div
        ref={previewContainerRef}
        className={`preview-container ${isDragOver ? "dragover" : ""}`}
        onDragOver={(event) => {
          event.preventDefault();
          if (!isExtracting && !uploadLocked) setIsDragOver(true);
        }}
        onDragLeave={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget)) {
            setIsDragOver(false);
          }
        }}
        onDrop={handleDrop}
      >
        {dropError && (
          <div className="status error" role="alert">
            {dropError}
          </div>
        )}

        {!file && <UploadState isDragOver={isDragOver} onClick={openPicker} />}

        {/* PDF：用 pdf.js 畫在 canvas 上，見 PdfPreview.jsx 裡的說明 */}
        {file && isPdf(file) && (
          <PdfPreview
            source={file}
            zoomPercent={zoomPercent}
            onMetricsChange={setPdfMetrics}
          />
        )}

        {/* 圖片：直接用 img 顯示。
            previewUrl 是在 effect 裡清掉的，換檔或重新上傳時會比 file 慢一拍，
            所以要先確認 file 還在，否則這一次 render 會讀到 null.type */}
        {file && previewUrl && !isPdf(file) && (
          <img
            className="preview-frame preview-image"
            style={{ width: `${zoomPercent}%` }}
            src={previewUrl}
            alt={file.name}
          />
        )}
      </div>

      {errorMessage && (
        <div className="preview-footer">
          <div role="alert" className="status error">
            {errorMessage}
          </div>
        </div>
      )}
    </section>
  );
}
