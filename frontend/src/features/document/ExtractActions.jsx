// 預覽區右上角的「開始辨識」按鈕。
//
// 這是這次 UX 改版最重要的一塊：上傳入口跟開始辨識現在都在中間，
// 使用者不用再跑去左側才能開始辨識。
// 這裡只管「什麼時候可以按、要顯示什麼字」，真正打 API 的邏輯
// 仍在 App.jsx 的 handleExtract，這裡只呼叫傳進來的 onExtract。

import { useId } from "react";
import Icon from "../../components/Icon.jsx";

export default function ExtractActions({
  onExtract,
  isExtracting,
  hasResult,
  canExtract,
  blockedReason,
}) {
  const hintId = useId();
  const showHint = !canExtract && !isExtracting;

  return (
    <div className="preview-actions">
      {!hasResult && <span
        className="extract-button-hint"
        tabIndex={showHint ? 0 : undefined}
        aria-label={showHint ? "開始辨識" : undefined}
        aria-describedby={showHint ? hintId : undefined}
      ><button
        type="button"
        className="btn btn-primary extract-button"
        onClick={onExtract}
        disabled={!canExtract || isExtracting}
        aria-describedby={showHint ? hintId : undefined}
      >
        {isExtracting ? (
          <span className="spinner" />
        ) : (
          <Icon name="sparkles" size={16} />
        )}
        {isExtracting ? "辨識中…" : "開始辨識"}
      </button>
        {showHint && <span id={hintId} role="tooltip" className="extract-tooltip">
          {blockedReason}
        </span>}
      </span>}
    </div>
  );
}
