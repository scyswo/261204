// 「本次欄位」區塊：數量與欄位 tag。
//
// 範本模式與自訂欄位模式看到的是同一份東西，所以抽成共用元件，
// 兩邊不要各寫一份，以免日後只改到其中一邊。
//
// 「儲存為範本」不在這裡——它在 SettingsModal 的底部按鈕列，
// 與「取消 / 套用設定」並列，因為那是整個設定視窗層級的動作。

import AddFieldChip from "./AddFieldChip.jsx";
import Chips from "./Chips.jsx";

export default function CurrentFields({
  fields,
  onRemove,
  canAddField = false,
  onAddField,
  emptyHint,
}) {
  return (
    <div className="field-current-block">
      <div className="field-current-header">
        <span className="field-current-title">本次欄位</span>
        <span className="field-current-count">{fields.length}</span>
      </div>

      <Chips
        fields={fields}
        onRemove={onRemove}
        trailing={canAddField ? <AddFieldChip onAdd={onAddField} /> : null}
      />

      {fields.length === 0 && <p className="field-current-empty">{emptyHint}</p>}
    </div>
  );
}
