// Entra ID (Azure AD) 登入設定。clientId / tenantId 從 .env 讀，
// 兩者都是 VITE_ 開頭，會被打包進前端 JS——這是預期行為，
// Entra 的 client ID / tenant ID 本來就是公開資訊，不是密鑰。
export const msalConfig = {
  auth: {
    clientId: import.meta.env.VITE_ENTRA_CLIENT_ID,
    authority: `https://login.microsoftonline.com/${
      import.meta.env.VITE_ENTRA_TENANT_ID
    }`,
    redirectUri: window.location.origin,
  },

  cache: {
    cacheLocation: "sessionStorage",
  },
};

// 登入時要跟 Microsoft 要的權限範圍。目前只需要基本的登入身分，
// 之後若要代打 Microsoft Graph API 再加對應的 scope
export const loginRequest = {
  scopes: ["User.Read"],
};

// 打自己後端 API 時要帶的 access token 的 scope。
// 後端用這個 scope 驗證 Authorization: Bearer <token>（見 backend/services/auth/auth.py）
export const apiRequest = {
  scopes: [import.meta.env.VITE_API_SCOPE],
};
