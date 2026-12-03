import { useEffect, useState } from "react";
import Icon from "../../components/Icon.jsx";
import EmptyState from "../../components/EmptyState.jsx";

export default function ResultPanel({ result, isExtracting, onResultChange, confirmed, onConfirmedChange, onClear }) {
  // 只有「是否正在編輯」屬於這個面板自己的 UI 狀態；欄位內容與確認狀態都放在上層，
  // AI 對話才能讀到並修改同一份結果。
  const [isEditing, setIsEditing] = useState(false);
  const fields = result?.fields ?? [];
  const raw = result?.raw ?? "";
  const names = fields.map(field => field.name.trim());
  const fieldError = names.some(name => !name) ? "欄位名稱不可空白。"
    : new Set(names).size !== names.length ? "欄位名稱不可重複。" : "";
  const canEdit = isEditing && !isExtracting;
  // 結果被清掉（換檔案、清空結果）才退出編輯；單純改欄位內容不該把使用者踢出編輯模式。
  useEffect(() => { if (!result) setIsEditing(false); }, [result]);
  useEffect(() => { if (isExtracting) setIsEditing(false); }, [isExtracting]);

  function updateField(index, changes) {
    if (!canEdit) return;
    onResultChange({ ...result, fields: fields.map((field, i) => i === index ? { ...field, ...changes } : field) });
  }

  function toggleEditing() {
    if (isExtracting || (isEditing && fieldError)) return;
    if (isEditing) onResultChange({ ...result, fields: fields.map(field => ({ ...field, name: field.name.trim() })) });
    else onConfirmedChange(false);
    setIsEditing(current => !current);
  }

  function addField() {
    if (!canEdit) return;
    onResultChange({ ...result, fields: [...fields, { name: "", value: "" }] });
  }

  function deleteField(index) {
    if (!canEdit) return;
    onResultChange({ ...result, fields: fields.filter((_, i) => i !== index) });
  }

  function exportResult() {
    window.alert("comming soon");
  }

  return (
    <aside className="right-panel workspace-card" aria-label="辨識結果" aria-busy={isExtracting}>
      <div className="result-header">
        <div>
          <h2 className="section-title"><Icon name="result" />辨識結果</h2>
          <p className="section-description">{isEditing ? "可新增、刪除或修改欄位，完成後請點「完成編輯」" : "目前為唯讀，點擊右上方「編輯」即可修改欄位"}</p>
        </div>
        {result && <div className="result-header-actions">
          <button type="button" className="btn btn-secondary" onClick={toggleEditing} disabled={isExtracting || (isEditing && Boolean(fieldError))} aria-pressed={isEditing}>{isEditing ? "完成編輯" : "編輯"}</button>
          <button type="button" className="btn btn-secondary result-clear" onClick={onClear} disabled={isExtracting}>清空結果</button>
        </div>}
      </div>
      <div className="result-content">
        {isExtracting ? <EmptyState loading title="辨識中…"><p>正在擷取您設定的欄位，請稍候片刻。</p></EmptyState>
          : !result ? <EmptyState icon="result" title="等待辨識結果"><p>上傳文件並點擊「開始辨識」後，<br />即可在這裡檢視、編輯與確認結果。</p></EmptyState>
          : <div className="result-reveal result-fields">
              <p className="result-response-label">{fields.length} 個欄位 · {isEditing ? "編輯中" : "唯讀"}</p>
              {fields.map((field, index) => <div className="result-field" key={index}>
                <div className="result-field-heading">
                  {isEditing ? <input aria-label={`欄位 ${index + 1} 名稱`} value={field.name} onChange={event => updateField(index, { name: event.target.value })} placeholder="欄位名稱" /> : <span>{field.name}</span>}
                  {isEditing && <button type="button" className="btn btn-ghost is-danger" aria-label={`刪除欄位 ${index + 1}`} onClick={() => deleteField(index)}>刪除</button>}
                </div>
                <textarea aria-label={`${field.name || `欄位 ${index + 1}`}內容`} rows={2} value={field.value} readOnly={!canEdit} onChange={event => updateField(index, { value: event.target.value })} placeholder={isEditing ? "未擷取到資料，請手動填寫" : "未擷取到資料"} />
              </div>)}
              {isEditing && <button type="button" className="btn btn-secondary" onClick={addField}><Icon name="plus" />新增欄位</button>}
              {isEditing && fieldError && <p role="alert" className="error">{fieldError}</p>}
              {!result.structured && <label className="result-field raw-response-editor">
                <span>辨識原文</span>
                <p className="section-description">這次回應無法自動對應欄位。請依原文填寫上方欄位，原文也會一併匯出。</p>
                <textarea rows={8} value={raw} readOnly={!canEdit} onChange={event => { if (!canEdit) return; onResultChange({ ...result, raw: event.target.value }); }} />
              </label>}
            </div>}
      </div>
      {result && <footer className="result-actions">
        <p role="status" className={confirmed ? "success" : ""}>{confirmed ? "已確認本次結果" : "請核對欄位後確認結果；修改後需重新確認。"}</p>
        <div className="result-action-buttons">
          <button className="btn btn-primary" type="button" onClick={() => { if (!isEditing && !isExtracting && !fieldError) onConfirmedChange(true); }} disabled={isExtracting || isEditing || Boolean(fieldError) || confirmed}>{confirmed ? "已確認" : "確認結果"}</button>
          <button className="btn btn-secondary" type="button" onClick={exportResult}>匯出</button>
        </div>
      </footer>}
    </aside>
  );
}
