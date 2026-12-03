// 「使用欄位範本」模式：選範本、看本次欄位、管理自己存的範本。
//
// 刪除 tag 只會改本次要解析的欄位（fields／onRemoveField），
// 不會動到範本本身；要把改動存回範本，要按下面 Manage 的「更新」。

import { useState } from "react";

import CurrentFields from "./CurrentFields.jsx";
import Select from "./Select.jsx";
import Manage from "./preset/Manage.jsx";
import Icon from "../../components/Icon.jsx";

export default function TemplateMode({
  presetId,
  customPresets,
  systemPresets,
  canAddField,
  loading,
  loadError,
  onRetry,
  fields,
  onSelectTemplate,
  onRemoveField,
  onAddField,
  selectedCustomPreset,
  onUpdateFields,
  onRename,
  onDelete,
}) {
  // 更新／改名／刪除範本後的提示訊息，只有這個模式會用到
  const [message, setMessage] = useState({ text: "", isError: false });

  function show(result) {
    setMessage({ text: result.text, isError: !result.ok });
    return result.ok;
  }

  function handleSelectTemplate(nextPresetId) {
    setMessage({ text: "", isError: false });
    onSelectTemplate(nextPresetId);
  }

  return (
    <div className="field-mode-panel">
      <div className="field-source-block">
        <Select
          presetId={presetId}
          customPresets={customPresets}
          systemPresets={systemPresets}
          loading={loading}
          onChange={handleSelectTemplate}
        />
        {loadError && (
          <div className="preset-save-status is-error" role="alert">
            {loadError}
            <button type="button" className="btn btn-secondary" onClick={onRetry}>
              重試
            </button>
          </div>
        )}
      </div>

      <div className="field-divider" />

      <CurrentFields
        fields={fields}
        onRemove={onRemoveField}
        canAddField={canAddField}
        onAddField={onAddField}
        emptyHint={canAddField ? "選擇範本，或直接用「+ 新增欄位」建立本次欄位" : "目前沒有欄位"}
      />

      {/* 告訴使用者另一個分頁能做什麼，不然很容易以為只能用範本 */}
      <div className="field-hint-card">
        <Icon name="bolt" size={18} />
        <div>
          <strong>自訂欄位：支援逗號或換行分隔，也可以混用</strong>
          <p>切換到「自訂欄位」後，輸入欄位名稱即可快速建立本次解析欄位。</p>
        </div>
      </div>

      {/* 選到的是「我的範本」才能更新、改名、刪除；系統範本不能改 */}
      {selectedCustomPreset && (
        <>
          <div className="field-divider" />

          <Manage
            key={selectedCustomPreset.id}
            preset={selectedCustomPreset}
            selectedFields={fields}
            onUpdateFields={() => show(onUpdateFields())}
            onRename={(name) => show(onRename(name))}
            onDelete={() => show(onDelete())}
          />

          {message.text && (
            <div
              className={
                message.isError
                  ? "preset-save-status is-error"
                  : "preset-save-status success"
              }
            >
              {message.text}
            </div>
          )}
        </>
      )}
    </div>
  );
}
