// 「儲存欄位範本」Modal：只在自訂欄位模式，且至少有一個欄位時會被打開。
//
// 這裡只管「範本名稱」這個輸入框跟提交驗證，
// 實際存檔（存 localStorage／之後接 API）交給上一層的 onSave。

import { useEffect, useState } from "react";

import Icon from "../../../components/Icon.jsx";

export default function SaveModal({ isOpen, fields, onClose, onSave }) {
  const [name, setName] = useState("");
  const [error, setError] = useState("");

  // 每次打開都是全新的一次儲存，不要留著上次打的字或錯誤訊息
  useEffect(() => {
    if (isOpen) {
      setName("");
      setError("");
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) {
      return;
    }

    function handleEscape(event) {
      if (event.key === "Escape") {
        onClose();
      }
    }

    window.addEventListener("keydown", handleEscape);
    return () => window.removeEventListener("keydown", handleEscape);
  }, [isOpen, onClose]);

  if (!isOpen) {
    return null;
  }

  function submit() {
    const trimmedName = name.trim();

    if (!trimmedName) {
      setError("請輸入範本名稱。");
      return;
    }

    const result = onSave(trimmedName);

    if (!result.ok) {
      setError(result.text);
      return;
    }

    onClose();
  }

  function handleKeyDown(event) {
    if (event.key !== "Enter" || event.nativeEvent.isComposing) {
      return;
    }

    event.preventDefault();
    submit();
  }

  return (
    <div className="field-modal-overlay" onClick={onClose}>
      <div
        className="field-modal"
        role="dialog"
        aria-modal="true"
        aria-label="儲存欄位範本"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="field-modal-header">
          <h3>儲存欄位範本</h3>
          <button
            type="button"
            className="icon-button"
            aria-label="關閉"
            onClick={onClose}
          >
            <Icon name="close" size={18} />
          </button>
        </div>

        <div className="field-modal-body">
          <div className="field-add">
            <label htmlFor="templateName">範本名稱</label>
            <input
              id="templateName"
              type="text"
              autoFocus
              value={name}
              onChange={(event) => {
                setName(event.target.value);
                setError("");
              }}
              onKeyDown={handleKeyDown}
              placeholder="例如：一般發票"
            />
          </div>

          <div className="field-modal-current">
            <div className="field-modal-current-label">
              此範本包含 {fields.length} 個欄位
            </div>
            <div className="save-modal-fields-preview">
              {fields.join("、")}
            </div>
          </div>

          {error && <div className="preset-save-status is-error">{error}</div>}
        </div>

        <div className="field-modal-footer">
          <button className="btn btn-secondary" type="button" onClick={onClose}>
            取消
          </button>
          <button className="btn btn-primary" type="button" onClick={submit}>
            儲存範本
          </button>
        </div>
      </div>
    </div>
  );
}
