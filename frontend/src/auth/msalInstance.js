// 全站共用同一個 MSAL instance：
// main.jsx 用它掛 <MsalProvider>、client.js 用它在打後端 API 前偷偷拿 access token。
// 兩邊各建一個 instance 會導致快取的登入狀態對不起來，所以拆出來共用。
import {
  EventType,
  InteractionRequiredAuthError,
  PublicClientApplication,
} from "@azure/msal-browser";

import { apiRequest, msalConfig } from "./msalConfig.js";

// 非安全連線（例如用區網 IP 而不是 localhost / HTTPS 開啟）時建構子會直接拋錯。
// 若讓它在模組載入階段炸掉，main.jsx 的安全連線檢查根本來不及執行，
// 畫面會停在一片空白讓人無從查起，所以這裡吞下錯誤，改由 initializeMsal 回報。
function createMsalInstance() {
  try {
    return new PublicClientApplication(msalConfig);
  } catch (error) {
    console.error("建立 MSAL instance 失敗", error);
    return null;
  }
}

export const msalInstance = createMsalInstance();

// main.jsx 要在畫面渲染前呼叫一次，完成初始化與「登入完自動設成 active account」
export async function initializeMsal() {
  if (!msalInstance) {
    throw new Error(
      "Microsoft 登入元件無法建立，請改用 HTTPS 或 http://localhost 開啟本站。",
    );
  }

  await msalInstance.initialize();

  const accounts = msalInstance.getAllAccounts();
  if (accounts.length > 0) {
    msalInstance.setActiveAccount(accounts[0]);
  }

  // 從 loginRedirect 回來發的是 LOGIN_SUCCESS，但從 acquireTokenRedirect
  // （見 getApiAccessToken）回來發的是 ACQUIRE_TOKEN_SUCCESS，兩種都要接，
  // 否則後者的情況下 active account 永遠是空的。
  msalInstance.addEventCallback((event) => {
    if (
      (event.eventType === EventType.LOGIN_SUCCESS ||
        event.eventType === EventType.ACQUIRE_TOKEN_SUCCESS) &&
      event.payload?.account
    ) {
      msalInstance.setActiveAccount(event.payload.account);
    }
  });
}

// 拿一張打後端 API 用的 access token（scope 見 VITE_API_SCOPE）。
// 優先靜默取得；靜默失敗且需要使用者互動時（例如 refresh token 過期），
// 整頁導轉去 Microsoft 重新登入——此時這支函式不會回傳，頁面即將離開。
//
// 頁面上常常同時有好幾個地方（抓使用者資料、上傳、辨識…）各自呼叫這支函式。
// 若不共用同一個 in-flight promise，靜默失敗時每個呼叫都會各自觸發一次
// acquireTokenRedirect，MSAL 只允許同時一個互動流程，後面的會直接丟出
// interaction_in_progress，畫面也會被反覆的整頁導轉弄到像是閃退。
let pendingTokenRequest = null;

// 導轉回來後工作區一掛載就會再要一次 token，若還是拿不到就又導轉，
// 頁面會永遠在登入頁與工作區之間彈跳。記一個旗標：同一個 session 內
// 已經為了拿 token 導轉過一次還是失敗時，就不再導轉，把錯誤丟出來讓畫面顯示。
const REDIRECT_ATTEMPTED_KEY = "app.apiToken.redirectAttempted";

// 測試跑在 node 環境（見 vitest.config.js）沒有 sessionStorage，
// 瀏覽器無痕模式下存取它也可能直接 throw。這個旗標只是防呆用的最佳努力，
// 拿不到就當作沒記錄過，不值得為它讓整個取 token 流程掛掉。
function readRedirectAttempted() {
  try {
    return globalThis.sessionStorage?.getItem(REDIRECT_ATTEMPTED_KEY) ?? null;
  } catch {
    return null;
  }
}

function writeRedirectAttempted(value) {
  try {
    if (value === null) {
      globalThis.sessionStorage?.removeItem(REDIRECT_ATTEMPTED_KEY);
    } else {
      globalThis.sessionStorage?.setItem(REDIRECT_ATTEMPTED_KEY, value);
    }
  } catch {
    // 存不進去就算了，最壞的情況是多導轉一次。
  }
}

export async function getApiAccessToken({ allowRedirect = true } = {}) {
  // useIsAuthenticated() 只看 getAllAccounts() 有沒有東西，getActiveAccount()
  // 則要有人呼叫過 setActiveAccount() 才有值。兩者不一致時畫面會顯示成已登入
  // 卻拿不到 token，所以這裡跟 App.jsx 一樣退回第一個帳號，並順手補設成 active。
  let account = msalInstance.getActiveAccount();

  if (!account) {
    account = msalInstance.getAllAccounts()[0];

    if (account) {
      msalInstance.setActiveAccount(account);
    }
  }

  if (!account) {
    throw new Error("尚未登入，請先重新整理頁面登入");
  }

  if (pendingTokenRequest) {
    return pendingTokenRequest;
  }

  pendingTokenRequest = (async () => {
    try {
      const result = await msalInstance.acquireTokenSilent({
        ...apiRequest,
        account,
      });

      writeRedirectAttempted(null);

      return result.accessToken;
    } catch (error) {
      if (error instanceof InteractionRequiredAuthError) {
        if (!allowRedirect) {
          throw new Error("登入狀態需要重新驗證，請重新登入後再試。");
        }

        if (readRedirectAttempted()) {
          writeRedirectAttempted(null);
          throw new Error(
            `重新登入後仍無法取得 API 權杖，請確認 Entra ID 的 scope 設定（VITE_API_SCOPE）與 API 權限同意狀態。原始錯誤：${error.errorCode || error.message}`,
          );
        }

        writeRedirectAttempted("1");
        await msalInstance.acquireTokenRedirect({ ...apiRequest, account });
        return null;
      }

      throw error;
    }
  })();

  try {
    return await pendingTokenRequest;
  } finally {
    pendingTokenRequest = null;
  }
}
