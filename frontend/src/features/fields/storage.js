// 「我的範本」目前存在這台瀏覽器的 localStorage。
//
// 這一層只管讀寫，完全不碰畫面。
// 之後要改成存到後端，只要動這支檔案，其他人都不用改。
//
// TODO(接 API)：改成呼叫 api/fields.js 的 fetchFieldPresets / createFieldPreset 等。

// 存在瀏覽器裡的名字，換一個名字就會讀不到舊資料
const STORAGE_KEY = "my-field-presets";

// 開啟網頁時，把上次存在瀏覽器裡的「我的範本」讀回來
export function loadPresets() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");

    // 存進去的東西如果壞掉或格式不對，只留下讀得懂的那幾筆
    if (!Array.isArray(saved)) {
      return [];
    }

    return saved.filter(
      (preset) =>
        preset && preset.id && preset.name && Array.isArray(preset.fields)
    );
  } catch {
    // 連讀都讀不出來時當作沒有範本，不要讓整個畫面掛掉
    return [];
  }
}

// 把整份「我的範本」寫回瀏覽器；成功回傳 true
export function savePresets(presets) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(presets));
    return true;
  } catch {
    // 無痕模式或瀏覽器擋住儲存時會失敗，讓呼叫的人去告訴使用者
    return false;
  }
}
