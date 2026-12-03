// 所有跟後端溝通的共用底層。
//
// 重要：前端不放任何 API Key。
// LibreChat 的 LIBRECHAT_API_KEY 只能留在後端的 .env，
// 由後端代打 LibreChat，前端永遠只打自己的後端。
// 放進前端 .env 的 VITE_ 變數會被打包進 JS 送到瀏覽器，等於公開。

import { getApiAccessToken } from "../auth/msalInstance.js";

// 後端位址。留空就走同一台（由 vite.config.js 的 proxy 轉送）
const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? "";

// 後端每一支 API 都要 Authorization: Bearer <Entra access token>
// （見 backend/services/auth/auth.py 的 get_current_user）
async function authHeaders(authOptions) {
  const token = await getApiAccessToken(authOptions);
  return token ? { Authorization: `Bearer ${token}` } : {};
}

// 把失敗的回應變成一句人看得懂的話。
//
// FastAPI 的錯誤是 {"detail": "訊息"}，直接拿 response.text() 會得到
// 整串 JSON 顯示在畫面上，所以這裡先試著把 detail 挖出來。
// 500 之類的回的是純文字（"Internal Server Error"），挖不到就原樣用。
async function toErrorMessage(response) {
  const body = await response.text().catch(() => "");

  if (!body) {
    return `HTTP ${response.status}`;
  }

  try {
    const detail = JSON.parse(body).detail;

    if (typeof detail === "string") {
      return detail;
    }

    // detail 也可能是物件（後端有幾支是丟 dict），那就整包轉字串
    if (detail) {
      return JSON.stringify(detail);
    }
  } catch {
    // 不是 JSON，往下用原始內容
  }

  return body;
}

// 呼叫後端並取回 JSON。失敗時丟出帶有後端訊息的錯誤
export async function requestJson(path, options = {}, authOptions) {
  options.signal?.throwIfAborted();
  const auth = await authHeaders(authOptions);
  options.signal?.throwIfAborted();

  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers: { "Content-Type": "application/json", ...auth, ...options.headers }
  });

  if (!response.ok) {
    throw new Error(await toErrorMessage(response));
  }

  return response.json();
}

// 上傳檔案這類要送 FormData 的，不能自己設 Content-Type，
// 瀏覽器會自己補上帶 boundary 的正確標頭
export async function requestUpload(path, formData, options = {}) {
  options.signal?.throwIfAborted();
  const auth = await authHeaders();
  options.signal?.throwIfAborted();

  const response = await fetch(`${API_BASE_URL}${path}`, {
    method: "POST",
    ...(options.signal ? { signal: options.signal } : {}),
    headers: { ...auth },
    body: formData
  });

  if (!response.ok) {
    throw new Error(await toErrorMessage(response));
  }

  return response.json();
}
