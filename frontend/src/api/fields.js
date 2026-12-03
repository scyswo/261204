// 欄位與欄位範本相關的後端呼叫。
//
// 系統範本從 API 讀取；自訂範本的畫面儲存流程仍使用 localStorage。
//
// 欄位一律由前端解析（見 features/fields/parseFields.js），
// 不再送去給 LLM 整理，所以這裡沒有對應的「文字轉欄位」端點。

import { requestJson } from "./client.js";

// 取得欄位範本清單：系統範本 + 這個使用者自己的範本。
// 預期後端回：{ "presets": [{ "id", "name", "fields": [], "is_system": true }] }
export async function fetchFieldPresets(options = {}) {
  const data = await requestJson("/api/v1/field-presets", options);

  return data.presets ?? [];
}

// 新增一個「我的範本」
export async function createFieldPreset(name, fields) {
  return requestJson("/api/v1/field-presets", {
    method: "POST",
    body: JSON.stringify({ name, fields })
  });
}

// 更新某個「我的範本」的名稱或欄位
export async function updateFieldPreset(presetId, changes) {
  return requestJson(`/api/v1/field-presets/${presetId}`, {
    method: "PATCH",
    body: JSON.stringify(changes)
  });
}

// 刪除某個「我的範本」
export async function deleteFieldPreset(presetId) {
  return requestJson(`/api/v1/field-presets/${presetId}`, {
    method: "DELETE"
  });
}
