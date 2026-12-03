// 「欄位設定」Modal。
//
// 與其他 Modal 不同的地方是它有「取消 / 套用設定」：
// Modal 裡的操作會即時反映在畫面上（範本一選，工具列的下拉就跟著變），
// 所以「取消」是靠打開當下拍的那份快照整份還原，而不是另外維護一套草稿欄位。
// 這樣 Modal 內外看到的永遠是同一份狀態，不會有兩份資料要同步。

import { useEffect, useRef, useState } from "react";

import Icon from "../../components/Icon.jsx";
import Fields from "./index.jsx";
import SaveModal from "./preset/SaveModal.jsx";

export default function SettingsModal({ isOpen, settings, selectedFields, onClose }) {
  // 打開當下的狀態；按「取消」或關閉時還原成這一份
  const snapshotRef = useRef(null);

  const [isSavePresetOpen, setIsSavePresetOpen] = useState(false);

  if (isOpen && !snapshotRef.current) {
    snapshotRef.current = settings.snapshot();
  }

  useEffect(() => {
    if (!isOpen) return undefined;

    function handleEscape(event) {
      if (event.key === "Escape") cancel();
    }

    window.addEventListener("keydown", handleEscape);
    return () => window.removeEventListener("keydown", handleEscape);
  });

  if (!isOpen) return null;

  function cancel() {
    if (snapshotRef.current) settings.restore(snapshotRef.current);
    snapshotRef.current = null;
    onClose();
  }

  function apply() {
    // 畫面上已經是最新狀態，套用只要把快照丟掉，不必再寫一次
    snapshotRef.current = null;
    onClose();
  }

  return (
    <div className="field-modal-overlay" onClick={cancel}>
      <div
        className="field-modal field-settings-modal"
        role="dialog"
        aria-modal="true"
        aria-label="欄位設定"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="field-modal-header">
          <div className="field-settings-heading">
            <Icon name="sliders" size={22} />
            <div>
              <h3>欄位設定</h3>
              <p className="section-description">選擇欄位範本，或建立本次解析欄位</p>
            </div>
          </div>
          <button type="button" className="icon-button" aria-label="關閉" onClick={cancel}>
            <Icon name="close" size={18} />
          </button>
        </div>

        <div className="field-modal-body">
          <Fields settings={settings} selectedFields={selectedFields} />
        </div>

        <div className="field-modal-footer field-settings-footer">
          {/* 存範本存的是「本次欄位」，沒有欄位就沒東西可存 */}
          {selectedFields.length > 0 && (
            <button
              className="btn btn-secondary field-save-preset"
              type="button"
              onClick={() => setIsSavePresetOpen(true)}
            >
              <Icon name="upload" size={16} />
              儲存為範本
            </button>
          )}

          <div className="field-settings-footer-actions">
            <button className="btn btn-secondary" type="button" onClick={cancel}>
              取消
            </button>
            <button className="btn btn-primary" type="button" onClick={apply}>
              套用設定
            </button>
          </div>
        </div>
      </div>

      <SaveModal
        isOpen={isSavePresetOpen}
        fields={selectedFields}
        onClose={() => setIsSavePresetOpen(false)}
        onSave={(name) => settings.customPresets.addPreset(name, selectedFields)}
      />
    </div>
  );
}
