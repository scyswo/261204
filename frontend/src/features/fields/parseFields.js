// 把自訂欄位輸入框裡的文字拆成欄位清單。
//
// 逗號、換行都可以當分隔符號，兩種也可以混用。
// 全形逗號（，）額外支援，方便中文輸入法直接打出來，不用切成半形。

export function parseFields(text) {
  const fields = text
    .split(/[,，\n]/)
    .map((item) => item.trim())
    .filter(Boolean);

  // 同一次輸入裡面自己重複的，只留一個
  return [...new Set(fields)];
}
