// 整個網頁的進入點：把 App 畫進 index.html 裡的 <div id="root">
import React from "react";
import ReactDOM from "react-dom/client";
import { MsalProvider } from "@azure/msal-react";
import { BrowserRouter } from "react-router-dom";

// Design tokens, shared controls, then workspace layouts.
import "./styles/theme.css";
import "./styles/base.css";
import "./styles/app.css";
import "./styles/login.css";

import App from "./App.jsx";
import { initializeMsal, msalInstance } from "./auth/msalInstance.js";

import LoginPage from "./features/auth/LoginPage.jsx";

const root = ReactDOM.createRoot(document.getElementById("root"));

async function startApp() {
  try {
    // HTTP 區網網址沒有 Web Crypto，必須在建立 MSAL 前檢查。
    if (!window.isSecureContext || !window.crypto?.subtle) {
      root.render(
        <LoginPage startupError="Microsoft 登入需要安全連線與支援 Web Crypto 的瀏覽器。請使用 HTTPS 網址；本機開發可使用 http://localhost:5100（遠端主機需先設定連接埠轉送），再重新整理頁面。" />,
      );
      return;
    }

    // 先完成初始化，再由 MsalProvider 處理 redirect 回傳結果。
    await initializeMsal();

    root.render(
      <React.StrictMode>
        <MsalProvider instance={msalInstance}>
          <BrowserRouter>
            <App />
          </BrowserRouter>
        </MsalProvider>
      </React.StrictMode>,
    );
  } catch (error) {
    console.error("Microsoft 登入初始化失敗", error);
    root.render(
      <LoginPage startupError="Microsoft 登入初始化失敗。請重新整理頁面；若持續發生，請聯絡管理員確認登入設定。" />,
    );
  }
}

void startApp();
