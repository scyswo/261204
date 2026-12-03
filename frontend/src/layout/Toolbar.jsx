// 工作區頂部的一列工具列：辨識模式 ｜ 欄位範本 ｜ 開始辨識。
//
// 改版前這三件事散在三個地方（辨識模式卡、欄位設定卡、預覽卡右上角），
// 現在收攏成同一列，使用者從左看到右就是一次辨識要做的決定。
//
// 開始辨識後整列收合成唯讀：模式切換鈕與「欄位設定」消失，只留下這次用了什麼。
// 這沿用原本 extractionStarted 的鎖定規則——一輪辨識綁定一份文件與一組設定。

import Icon from "../components/Icon.jsx";
import Select from "../features/fields/Select.jsx";
import ExtractActions from "../features/document/ExtractActions.jsx";

const MODES = [
  { id: "invoice", label: "發票辨識" },
  { id: "general", label: "一般文件辨識" },
];

const MODE_DESCRIPTION = {
  invoice: "選擇欄位範本，並設定欄位後即可開始辨識",
  general: "系統將解析文件完整內容，無需設定辨識欄位",
};

export default function Toolbar({
  recognitionMode, onRecognitionModeChange,
  fieldSettings, selectedFields, onOpenFieldSettings,
  extractionStarted, isExtracting, onExtract, hasResult, hasFile,
}) {
  const isInvoiceMode = recognitionMode === "invoice";
  // 開始辨識後不能再改設定，整列只剩「這次用了什麼」
  const isLocked = extractionStarted;
  const modeLabel = MODES.find((mode) => mode.id === recognitionMode)?.label ?? "";

  // 沒檔案就不能辨識。這顆按鈕原本在預覽卡裡，有檔案才會出現；
  // 搬到工具列後一直都在，所以檔案的條件要自己檢查。
  const canExtract = hasFile && (!isInvoiceMode || selectedFields.length > 0);
  const blockedReason = !hasFile
    ? "請先上傳文件"
    : canExtract ? "" : "請選擇欲解析欄位";

  return (
    <div className="toolbar-card workspace-card">
      <div className="toolbar-block toolbar-block-mode">
        <Icon name="grid" size={20} className="toolbar-icon" />
        <div className="toolbar-block-body">
          <span className="toolbar-title">{isLocked ? modeLabel : "辨識模式"}</span>
          <span className="toolbar-desc">
            {isLocked ? MODE_DESCRIPTION[recognitionMode] : "選擇文件類型，以取得最佳的辨識效果"}
          </span>
        </div>

        {!isLocked && (
          <div className="field-mode-toggle toolbar-toggle" role="tablist" aria-label="辨識模式">
            {MODES.map((mode) => (
              <button
                key={mode.id}
                type="button"
                role="tab"
                aria-selected={recognitionMode === mode.id}
                disabled={isExtracting}
                className={
                  recognitionMode === mode.id
                    ? "field-mode-toggle-item is-active"
                    : "field-mode-toggle-item"
                }
                onClick={() => onRecognitionModeChange(mode.id)}
              >
                {mode.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* 一般文件辨識解析整份文件，不需要欄位，這一區整塊不出現 */}
      {isInvoiceMode && (
          <div className="toolbar-block toolbar-block-fields">
            <Icon name="settings" size={20} className="toolbar-icon" />
            <div className="toolbar-block-body">
              <span className="toolbar-title">欄位範本</span>
              <span className="toolbar-desc">選擇欄位範本，或建立本次解析欄位</span>
            </div>

            <div className="toolbar-field-row">
              {/* 系統範本是跟後端拿的，載入失敗時要在這裡就講清楚，
                  不能只留一個空下拉讓使用者以為沒有範本 */}
              {fieldSettings.systemPresets.error ? (
                <div className="toolbar-preset-error" role="alert">
                  <span>{fieldSettings.systemPresets.error}</span>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={fieldSettings.systemPresets.retry}
                  >
                    重試
                  </button>
                </div>
              ) : (
              <Select
                label={null}
                disabled={isLocked || isExtracting}
                presetId={fieldSettings.selectedTemplateId}
                customPresets={fieldSettings.customPresets.presets}
                systemPresets={fieldSettings.systemPresets.presets}
                loading={fieldSettings.systemPresets.loading}
                onChange={fieldSettings.selectTemplate}
              />
              )}

              {!isLocked && (
                <button
                  type="button"
                  className="btn btn-secondary toolbar-settings-button"
                  onClick={onOpenFieldSettings}
                  disabled={isExtracting}
                >
                  <Icon name="settings" size={16} />
                  欄位設定
                </button>
              )}
            </div>
          </div>
      )}

      <div className="toolbar-actions">
        <ExtractActions
          onExtract={onExtract}
          isExtracting={isExtracting}
          hasResult={hasResult}
          canExtract={canExtract}
          blockedReason={blockedReason}
        />
      </div>
    </div>
  );
}
