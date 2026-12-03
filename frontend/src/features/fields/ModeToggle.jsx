// 欄位設定的兩種模式切換：使用欄位範本 / 自訂欄位。
//
// 純粹的分段按鈕，不管欄位或範本的邏輯，切換後交給上一層決定要顯示什麼。

const MODES = [
  { id: "template", label: "使用欄位範本" },
  { id: "custom", label: "自訂欄位" },
];

// variant="tabs"：欄位設定 Modal 用的底線分頁；預設是工作區用的膠囊切換。
export default function ModeToggle({ mode, onChange, variant = "pill" }) {
  const isTabs = variant === "tabs";

  return (
    <div className={isTabs ? "field-tabs" : "field-mode-toggle"} role="tablist" aria-label="欄位設定模式">
      {MODES.map((item) => (
        <button
          key={item.id}
          type="button"
          role="tab"
          aria-selected={mode === item.id}
          className={
            (isTabs ? "field-tab" : "field-mode-toggle-item") +
            (mode === item.id ? " is-active" : "")
          }
          onClick={() => onChange(item.id)}
        >
          {item.label}
        </button>
      ))}
    </div>
  );
}
