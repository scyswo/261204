import { useEffect, useState } from "react";

import Icon from "../components/Icon.jsx";
import Toolbar from "./Toolbar.jsx";
import SettingsModal from "../features/fields/SettingsModal.jsx";
import DocumentWorkspace from "../features/document/DocumentWorkspace.jsx";
import ResultPanel from "../features/result/Panel.jsx";
import FullTextPanel from "../features/result/FullTextPanel.jsx";

export default function Workspace({
  selectedFile, onFileSelected, selectedFields,
  extractMessage, isExtracting, onExtract, extractResult, onClearResult,
  onResultChange, resultConfirmed, onResultConfirmedChange,
  extractionStarted,
  recognitionMode, onRecognitionModeChange, fullTextResult,
  fieldSettings, isFieldSettingsOpen, onOpenFieldSettings, onCloseFieldSettings,
}) {
  // 一般文件辨識不設欄位，結果換成逐頁全文的面板。
  const isGeneralMode = recognitionMode === "general";
  const hasResult = Boolean(isGeneralMode ? fullTextResult : extractResult);

  // 窄版面時預覽與結果改成分頁顯示，這是當下停在哪一頁。
  // 寬版面兩塊並排，這個狀態不影響畫面（分頁列本身會被 CSS 藏起來）。
  const [activeTab, setActiveTab] = useState("preview");

  // 辨識出結果就翻到結果頁，結果被清掉就翻回預覽頁。
  // 只在「有沒有結果」真的改變時才跑，所以使用者手動切換的選擇會被保留。
  useEffect(() => {
    setActiveTab(hasResult ? "result" : "preview");
  }, [hasResult]);

  const resultTabLabel = isGeneralMode ? "文件辨識結果" : "辨識結果";

  return (
    <main className={`workspace-layout${extractionStarted ? " workspace-layout-recognizing" : ""}`}>
      {/* 外層只是量寬度用的容器：工具列依自己的實際寬度決定排一行還兩行，
          不必知道 AI 助手是不是展開 */}
      <div className="toolbar-shell">
      <Toolbar
        recognitionMode={recognitionMode}
        onRecognitionModeChange={onRecognitionModeChange}
        fieldSettings={fieldSettings}
        selectedFields={selectedFields}
        onOpenFieldSettings={onOpenFieldSettings}
        extractionStarted={extractionStarted}
        isExtracting={isExtracting}
        onExtract={onExtract}
        hasResult={hasResult}
        hasFile={Boolean(selectedFile)}
      />
      </div>

      {/* 只在窄版面顯示（見 app.css 的 container query）。
          寬版面兩塊並排，不需要切換 */}
      <div className="workspace-tabs" role="tablist" aria-label="工作區檢視">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "preview"}
          className={activeTab === "preview" ? "workspace-tab is-active" : "workspace-tab"}
          onClick={() => setActiveTab("preview")}
        >
          <Icon name="document" size={16} />
          文件上傳 / 文件預覽
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "result"}
          className={activeTab === "result" ? "workspace-tab is-active" : "workspace-tab"}
          onClick={() => setActiveTab("result")}
        >
          <Icon name="result" size={16} />
          {resultTabLabel}
          {/* 有結果但停在預覽頁時，提示另一頁有東西可看 */}
          {hasResult && <span className="workspace-tab-dot" aria-hidden="true" />}
        </button>
      </div>

      <div className={`workspace workspace-showing-${activeTab}`}>
        <DocumentWorkspace
          file={selectedFile} onFileSelected={onFileSelected}
          message={extractMessage}
          isExtracting={isExtracting}
          uploadLocked={extractionStarted}
        />
        {isGeneralMode ? <FullTextPanel
          result={fullTextResult} isExtracting={isExtracting}
        /> : <ResultPanel
          result={extractResult} isExtracting={isExtracting}
          onResultChange={onResultChange}
          confirmed={resultConfirmed} onConfirmedChange={onResultConfirmedChange}
          onClear={onClearResult}
          fileName={selectedFile?.name}
        />}
      </div>

      <SettingsModal
        isOpen={isFieldSettingsOpen}
        settings={fieldSettings}
        selectedFields={selectedFields}
        onClose={onCloseFieldSettings}
      />
    </main>
  );
}
