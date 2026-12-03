// 目前選到的欄位，一個欄位一個標籤，每個標籤右邊有個 × 可以單獨移除。
//
// trailing：接在標籤最後面的額外元素，例如「+ 新增欄位」的按鈕，
// 讓它跟著標籤一起排列、一起換行。

export default function Chips({ fields, onRemove, trailing }) {
  return (
    <div className="field-list">
      {fields.map((field) => (
        <div className="field-chip" key={field}>
          {field}
          <button
            type="button"
            onClick={() => onRemove(field)}
            aria-label={`移除 ${field}`}
          >
            ×
          </button>
        </div>
      ))}
      {trailing}
    </div>
  );
}
