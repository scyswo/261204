// 「自訂欄位」模式：textarea 直接輸入，前端自己拆欄位，不經過 LLM。
//
// text 是使用者打的原始文字，fields 是拆好、去重複後的結果，
// 兩邊都由上一層 (index.jsx) 保管，這裡只負責顯示與回報使用者的操作。

import CurrentFields from "./CurrentFields.jsx";

export default function CustomMode({
  text,
  fields,
  onTextChange,
  onRemoveField,
}) {
  return (
    <div className="field-mode-panel">
      <div className="field-source-block field-add">
        <label htmlFor="customFieldText">自訂欄位</label>

        <textarea
          id="customFieldText"
          className="field-modal-textarea custom-field-textarea"
          value={text}
          onChange={(event) => onTextChange(event.target.value)}
          placeholder={
            "請輸入欲擷取的欄位，例如：\n\n發票號碼, 發票日期, 總金額\n\n或每行輸入一個欄位"
          }
        />

        <div className="field-add-hint">支援逗號或換行分隔，也可以混用</div>
      </div>

      <div className="field-divider" />

      <CurrentFields
        fields={fields}
        onRemove={onRemoveField}
        emptyHint="輸入欄位後，會顯示在這裡"
      />
    </div>
  );
}
