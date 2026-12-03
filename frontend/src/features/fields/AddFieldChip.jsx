// 接在「本次欄位」標籤列最後的「+ 新增欄位」。
//
// 範本模式原本只能刪 tag（onRemoveField），沒有任何辦法加欄位，
// 導致「更新範本」形同「只能把範本欄位變少」。這顆按鈕補上新增的那一半：
// 點一下變成小輸入框，Enter 加進 selectedFields，可以連續加好幾個。

import { useRef, useState } from "react";

export default function AddFieldChip({ onAdd }) {
  const [isEditing, setIsEditing] = useState(false);
  const [value, setValue] = useState("");
  const inputRef = useRef(null);

  function commit() {
    const trimmed = value.trim();

    if (trimmed) {
      onAdd(trimmed);
    }

    setValue("");
  }

  function handleKeyDown(event) {
    // 打中文選字時的 Enter 是選字，不是送出
    if (event.nativeEvent.isComposing) {
      return;
    }

    if (event.key === "Enter") {
      event.preventDefault();

      // 沒打字就按 Enter：當作打完了，收起輸入框
      if (!value.trim()) {
        setIsEditing(false);
        return;
      }

      // 加完不關閉，讓使用者可以連續加下一個欄位
      commit();
      inputRef.current?.focus();
      return;
    }

    if (event.key === "Escape") {
      setValue("");
      setIsEditing(false);
    }
  }

  function handleBlur() {
    commit();
    setIsEditing(false);
  }

  if (isEditing) {
    return (
      <input
        ref={inputRef}
        type="text"
        className="field-chip-add-input"
        value={value}
        onChange={(event) => setValue(event.target.value)}
        onKeyDown={handleKeyDown}
        onBlur={handleBlur}
        placeholder="欄位名稱"
        aria-label="新增欄位"
        autoFocus
      />
    );
  }

  return (
    <button
      type="button"
      className="field-chip-add"
      onClick={() => setIsEditing(true)}
    >
      + 新增欄位
    </button>
  );
}
