// 文件上傳與辨識這兩支後端端點。
//
// 兩支都是後端已經寫好的（backend/route/documents_router.py），
// 這裡只負責「組出它要的 request、把回應整理成畫面好用的形狀」。

import { requestJson, requestUpload } from "./client.js";

// 上傳文件。
//
// 後端要 multipart，欄位名固定是 file（後端寫 File(...) 綁在 file 這個參數上）。
// 回：{ document_id, file_name, file_type, status }
//
// document_id 長得像 DOC_1A2B3C4D，後面每一支 API 都靠它指涉這份文件。
export async function uploadDocument(file, options = {}) {
  const formData = new FormData();

  formData.append("file", file);

  return requestUpload("/api/v1/documents/upload", formData, options);
}

// 回：{ fields: { "日期": "2026-09-11", "金額": 100 }, response_id: "<這輪的 id>" }
// 後端依 selected_fields 建立並驗證輸出 schema。
//
// 欄位包在 fields 裡，是為了避免使用者自訂的欄位名稱剛好叫 response_id 而撞名。
// response_id 是 AI 助手的起點：辨識是唯一夾帶文件的一輪，助手之後只延續這段對話。
export async function createExtraction({ documentId, fields }) {
  return requestJson("/api/v1/documents/extractions", {
    method: "POST",
    body: JSON.stringify({
      document_id: documentId,
      selected_fields: fields,
      user_message: "請擷取指定欄位"
    })
  });
}

// 一般文件辨識：不指定欄位，請後端逐頁回傳整份文件的內容。
//
// ⚠️ 後端目前沒有這支端點（/documents/full-text 尚未實作），直接呼叫會拿到 404。
// App.jsx 的 USE_MOCK_FULL_TEXT 開著，走的是假資料，所以這個函式現在不會被呼叫到。
// 後端補上端點後，把那個旗標關掉即可，這裡不用改。
//
// 回：{
//   pages: [{ page_number: 1, markdown: "# 標題…", text: "標題…" }],
//   page_count,            // 頁數
//   response_id            // 這輪的 id，AI 助手延續用
// }
//
// 每頁同時給 markdown 與 text：前者是加了結構標記的格式化內容，後者是純文字原文，
// 兩份文字相同、只差標記。一次拿兩份，使用者在「格式化內容 / 原始文字」之間切換時
// 就不必重新辨識一次。
export async function createFullTextExtraction({ documentId }) {
  return requestJson("/api/v1/documents/full-text", {
    method: "POST",
    body: JSON.stringify({ document_id: documentId })
  });
}

// AI 助手的自由對話。只能延續既有對話，不接受附件。
//
// previousResponseId 是必要的：對話一律由辨識那一輪開啟，後端沒有它就回 409
// （detail.code === "assistant_unavailable"），代表助手在辨識之前不可用。
// fields 是使用者畫面上當下的欄位（含手動改過的內容）。帶上它，助手才看得到
// 最新狀態；使用者要求增刪改欄位時，後端會驗證並套用助手提出的修改。
//
// 回：{
//   message,               // 要顯示的回覆（已去掉修改區塊）
//   response_id,           // 這輪的 id，下一輪延續用
//   applied,               // 實際套用的操作，空陣列代表這次只是對話
//   fields,                // 套用後的欄位；沒有變更時原樣回傳
//   edit_error             // 選填；有值代表這次的修改被擋下來了
// }
export async function sendChatMessage({ message, previousResponseId, fields }, options = {}) {
  return requestJson("/api/v1/chat/completions", {
    ...(options.signal ? { signal: options.signal } : {}),
    method: "POST",
    body: JSON.stringify({
      user_message: message,
      previous_response_id: previousResponseId ?? null,
      ...(fields ? { fields } : {})
    })
  });
}
