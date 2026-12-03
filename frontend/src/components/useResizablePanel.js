// 讓展開的 AI 助手可以用左緣把手拖曳調整寬度。
//
// 寬度寫進 :root 的 CSS 變數，而不是用 inline style 直接套在面板上——
// 因為工作區的寬度是 calc(100% - 變數)，兩邊必須讀同一個來源，
// 才不會出現面板與工作區寬度對不上、中間露出縫隙的情況。
//
// 單位用百分比：使用者調整視窗大小時比例維持不變，不必重新拖一次。

import { useCallback, useEffect, useRef, useState } from "react";

const STORAGE_KEY = "ai-panel-width";
const DEFAULT_WIDTH = 30;
// 下限保證助手還讀得到對話，上限保證工作區還看得到文件
const MIN_WIDTH = 20;
const MAX_WIDTH = 50;
// 鍵盤操作一次調整的幅度
const STEP = 2;

function clamp(value) {
  return Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, value));
}

function readStoredWidth() {
  try {
    const stored = Number(window.localStorage.getItem(STORAGE_KEY));
    return Number.isFinite(stored) && stored > 0 ? clamp(stored) : DEFAULT_WIDTH;
  } catch {
    // 無痕模式或封鎖儲存空間時讀不到，用預設值就好
    return DEFAULT_WIDTH;
  }
}

export default function useResizablePanel(enabled) {
  const [width, setWidth] = useState(readStoredWidth);
  const dragState = useRef(null);

  // 面板與工作區都讀這個變數，寬度才會一致
  useEffect(() => {
    document.documentElement.style.setProperty("--agent-panel-width", `${width}%`);
  }, [width]);

  // 拖完才寫入，拖曳過程中不要一直碰 localStorage
  const persist = useCallback((value) => {
    try {
      window.localStorage.setItem(STORAGE_KEY, String(value));
    } catch {
      // 存不進去不影響使用，這次的調整仍然有效
    }
  }, []);

  useEffect(() => {
    if (!enabled) return undefined;

    function handleMove(event) {
      if (!dragState.current) return;
      const { startX, startWidth } = dragState.current;
      // 把手在面板左緣：往左拖是變寬，所以位移要取反
      const deltaPercent = ((startX - event.clientX) / window.innerWidth) * 100;
      setWidth(clamp(startWidth + deltaPercent));
    }

    function handleUp() {
      if (!dragState.current) return;
      dragState.current = null;
      document.body.classList.remove("is-resizing-panel");
      setWidth((current) => {
        persist(current);
        return current;
      });
    }

    window.addEventListener("pointermove", handleMove);
    window.addEventListener("pointerup", handleUp);
    window.addEventListener("pointercancel", handleUp);

    return () => {
      window.removeEventListener("pointermove", handleMove);
      window.removeEventListener("pointerup", handleUp);
      window.removeEventListener("pointercancel", handleUp);
    };
  }, [enabled, persist]);

  function handlePointerDown(event) {
    // 只接左鍵與觸控，右鍵選單不該開始拖曳
    if (event.button !== 0) return;
    event.preventDefault();
    dragState.current = { startX: event.clientX, startWidth: width };
    // 拖曳過程中鎖住游標樣式並停用選取，不然會選到面板裡的文字
    document.body.classList.add("is-resizing-panel");
  }

  // 鍵盤也要能調整，拖曳不該是唯一的操作方式
  function handleKeyDown(event) {
    const direction = event.key === "ArrowLeft" ? 1 : event.key === "ArrowRight" ? -1 : 0;
    if (!direction) return;
    event.preventDefault();
    const next = clamp(width + direction * STEP);
    setWidth(next);
    persist(next);
  }

  return {
    width,
    handleProps: {
      role: "separator",
      "aria-label": "調整 AI 助手寬度",
      "aria-orientation": "vertical",
      "aria-valuenow": Math.round(width),
      "aria-valuemin": MIN_WIDTH,
      "aria-valuemax": MAX_WIDTH,
      tabIndex: 0,
      className: "agent-resize-handle",
      onPointerDown: handlePointerDown,
      onKeyDown: handleKeyDown,
    },
  };
}
