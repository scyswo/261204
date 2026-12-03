// 選到「我的範本」時才出現的這一塊：更新欄位、改名、刪除。
//
// 三種畫面互斥，所以用一個 mode 表示：
//   idle          操作按鈕列
//   rename        改名輸入框
//   confirmDelete 刪除確認
//
// 換範本時上一層會用 key={preset.id} 讓這個元件重新掛載，
// mode 和改名中的文字都會自動回到初始值，不用手動清。

import { useState } from "react";

import { IconUpdate, IconRename, IconDelete } from "./icons.jsx";

export default function Manage({
  preset,
  selectedFields,
  onUpdateFields,
  onRename,
  onDelete
}) {
  const [mode, setMode] = useState("idle");

  // 改名中的暫存文字
  const [renameValue, setRenameValue] = useState("");

  // 畫面上的欄位跟範本存的不一樣時，「更新」才可以按，避免沒事亂按
  const hasFieldChanges =
    preset.fields.length !== selectedFields.length ||
    preset.fields.some((field, index) => field !== selectedFields[index]);

  // 按「重新命名」：先把現在的名字帶進輸入框，使用者通常只是要微調
  function startRename() {
    setRenameValue(preset.name);
    setMode("rename");
  }

  // 改名成功才收起輸入框；失敗（例如沒打名字）就留在原地讓使用者改
  function submitRename() {
    if (onRename(renameValue)) {
      setMode("idle");
    }
  }

  // 在改名輸入框：Enter 等於確定，Esc 等於取消
  function handleRenameKeyDown(event) {
    if (event.key === "Escape") {
      setMode("idle");
      return;
    }

    // 打中文選字時的 Enter 不算送出
    if (event.key !== "Enter" || event.nativeEvent.isComposing) {
      return;
    }

    event.preventDefault();
    submitRename();
  }

  return (
    <div className="preset-manage">
      <div className="preset-manage-header">範本管理</div>
      <div className="preset-manage-current">
        目前範本：<span className="preset-manage-name">{preset.name}</span>
      </div>

      {mode === "rename" && (
        <div className="preset-save-row">
          <input
            type="text"
            value={renameValue}
            onChange={(event) => setRenameValue(event.target.value)}
            onKeyDown={handleRenameKeyDown}
            placeholder="新的範本名稱"
            autoFocus
          />

          <button
            className="btn btn-secondary"
            type="button"
            onClick={submitRename}
          >
            確定
          </button>

          <button
            className="btn btn-secondary"
            type="button"
            onClick={() => setMode("idle")}
          >
            取消
          </button>
        </div>
      )}

      {/* 刪除要再確認一次，避免手滑 */}
      {mode === "confirmDelete" && (
        <div className="confirm-box">
          <div className="confirm-title">⚠ 刪除後無法復原</div>

          <div className="confirm-text">
            確定要刪除範本「{preset.name}」嗎？
          </div>

          <div className="confirm-actions">
            <button
              className="confirm-btn"
              type="button"
              onClick={() => setMode("idle")}
            >
              取消
            </button>

            <button
              className="confirm-btn is-danger"
              type="button"
              onClick={onDelete}
            >
              確定刪除
            </button>
          </div>
        </div>
      )}

      {/* 更新／改名是常用的次要操作放左邊；刪除拉開距離放右邊，避免手滑點到 */}
      {mode === "idle" && (
        <div className="preset-manage-actions">
          <div className="preset-manage-actions-primary">
            <button
              className="btn btn-outline-primary"
              type="button"
              onClick={onUpdateFields}
              disabled={!hasFieldChanges}
              title={
                hasFieldChanges
                  ? "把這個範本的欄位換成目前畫面上的欄位"
                  : "目前欄位和這個範本一樣，沒有東西要更新"
              }
            >
              <IconUpdate />
              更新範本
            </button>

            <button
              className="btn btn-ghost"
              type="button"
              onClick={startRename}
              title="修改這個範本的名稱"
            >
              <IconRename />
              重新命名
            </button>
          </div>

          <button
            className="btn btn-ghost is-danger"
            type="button"
            onClick={() => setMode("confirmDelete")}
            title="刪除這個範本"
          >
            <IconDelete />
            刪除
          </button>
        </div>
      )}
    </div>
  );
}
