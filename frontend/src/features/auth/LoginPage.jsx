// 最初的登入畫面（UI-07）：左側品牌 / 系統介紹，右側 Microsoft SSO 登入。
//
// 圖片都先留空間、指到 /images/ 底下的檔名，實際圖檔由設計端自行放進
// frontend/public/images/。找不到檔案時瀏覽器只會顯示破圖示，不影響版面。
//
// 登入動作本身仍然只是呼叫上一層傳進來的 onLogin（目前是 App.jsx 的
// setIsAuthenticated(true)，之後接上真正的 Microsoft / Entra ID 流程時，
// 只要把 onLogin 換成真正會回傳 Promise 的呼叫，這裡的 loading／error
// 處理就可以直接接上，UI 不用再改。

import { useState } from "react";

import Icon from "../../components/Icon.jsx";
import MicrosoftIcon from "./MicrosoftIcon.jsx";

export default function LoginPage({ onLogin, startupError = "" }) {
  // 按下登入後鎖住按鈕，避免重複點擊；失敗時顯示 inline 錯誤訊息
  const [isConnecting, setIsConnecting] = useState(false);
  const [error, setError] = useState("");

  async function handleLoginClick() {
    if (isConnecting || startupError) {
      return;
    }

    setIsConnecting(true);
    setError("");

    try {
      await onLogin();
    } catch {
      setError("Microsoft 登入失敗，請稍後再試。");
    } finally {
      setIsConnecting(false);
    }
  }

  return (
    <div className="login-page">
      <div className="login-container">
        <section className="login-hero">
          <div className="login-hero-inner">
            <div className="hero-brand">
              <img
                className="hero-brand-logo"
                src="/images/logo.png"
                alt="發票辨識系統 Logo"
              />
              <div>
                <div className="hero-brand-title">發票辨識系統</div>
                <div className="hero-brand-subtitle">Invoice Recognition</div>
              </div>
            </div>

            <div className="hero-heading-block">
              <h1 className="hero-title">
                讓發票處理<span className="hero-title-accent">更簡單</span>
              </h1>
              <p className="hero-subtitle">
                AI 智能辨識・快速準確・提升工作效率
              </p>
            </div>

            <img
              className="hero-illustration"
              src="/images/invoice.png"
              alt="電子發票智慧辨識與資料擷取示意圖"
            />

            <div className="hero-features">
              <div className="hero-feature">
                <img
                  className="hero-feature-icon"
                  src="/images/thunder.png"
                  alt=""
                />
                <div className="hero-feature-title">快速辨識</div>
                <div className="hero-feature-desc">同時支援圖檔與pdf</div>
              </div>
              <div className="hero-feature">
                <img
                  className="hero-feature-icon"
                  src="/images/target.png"
                  alt=""
                />
                <div className="hero-feature-title">準確可靠</div>
                <div className="hero-feature-desc">AI 智能辨識技術</div>
              </div>
              <div className="hero-feature">
                <img
                  className="hero-feature-icon"
                  src="/images/security.png"
                  alt=""
                />
                <div className="hero-feature-title">安全便捷</div>
                <div className="hero-feature-desc">使用公司內部資源</div>
              </div>
            </div>
          </div>
        </section>

        <section className="login-panel">
          <details className="help-menu login-help-menu">
            <summary className="login-help-link">
              <Icon name="help" size={16} />
              使用說明
            </summary>
            <div className="help-content">
              <strong>開始處理您的發票</strong>
              <ol>
                <li>使用微軟帳號登入。</li>
                <li>上傳 PDF 或圖片文件。</li>
                <li>設定欄位後點擊「開始辨識」。</li>
              </ol>
            </div>
          </details>

          <img
            className="login-panel-illustration"
            src="/images/city.png"
            alt=""
            aria-hidden="true"
          />

          <div className="login-panel-content">
            <img
              className="login-panel-logo"
              src="/images/logo.png"
              alt="發票辨識系統 Logo"
            />

            <div className="login-panel-title">
              <div className="login-panel-title-cn">發票辨識系統</div>
              <div className="login-panel-title-en">Invoice Recognition</div>
            </div>

            <div className="login-divider">
              <span>使用微軟帳號登入</span>
            </div>

            <button
              type="button"
              className="ms-login-button"
              onClick={handleLoginClick}
              disabled={isConnecting || Boolean(startupError)}
            >
              <MicrosoftIcon size={28} />
              <span className="ms-login-text">
                {isConnecting
                  ? "正在連線 Microsoft..."
                  : "使用 Microsoft 帳號登入"}
              </span>
              {isConnecting ? (
                <span className="spinner" aria-hidden="true" />
              ) : (
                <Icon name="chevronRight" size={20} />
              )}
            </button>

            {(startupError || error) && (
              <div className="login-error" role="alert">
                {startupError || error}
              </div>
            )}

            {/* <div className="login-security-note">
              <Icon name="shield" size={20} />
              <p>
                透過 Microsoft 帳號登入，提供更安全、便捷的使用體驗，
                無需額外註冊帳號。
              </p>
            </div> */}
          </div>

          <p className="login-panel-footer">
            © 2026 發票辨識系統｜保護資料・提升效率・創造價值
          </p>
        </section>
      </div>
    </div>
  );
}
