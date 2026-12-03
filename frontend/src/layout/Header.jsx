import Icon from "../components/Icon.jsx";

export default function Header({ userName, onLogout, testPermission, onManageAccounts, onReupload, canReupload, isExtracting }) {
  return (
    <header className="header">
      <div className="header-left">
        <img className="header-logo" src="/images/logo.png" alt="Logo" />
        <h1 className="title">文件辨識系統</h1>
      </div>
      <div className="header-right">
        {canReupload && <button
          type="button"
          className="btn btn-secondary"
          onClick={onReupload}
          disabled={isExtracting}
        >
          <Icon name="upload" size={18} />重新上傳
        </button>}
        <details className="help-menu">
          <summary><Icon name="help" size={18} /><span>使用說明</span></summary>
          <div className="help-content">
            <strong>發票辨識</strong>
            <ol>
              <li>套用欄位範本或加入自訂欄位。</li>
              <li>上傳文件並點擊「開始辨識」。</li>
              <li>在右側修正欄位，確認結果後匯出。</li>
            </ol>
            <p>確認僅適用於本次頁面的結果，請匯出以保留資料。</p>
            <strong>一般文件辨識</strong>
            <ol>
              <li>在「辨識模式」選擇一般文件辨識，不需設定欄位。</li>
              <li>上傳文件並點擊「開始辨識」。</li>
              <li>在右側逐頁檢視內容，可切換格式化或原始文字後複製。</li>
            </ol>
            <p>辨識完成後仍可切換模式，切換會清除目前的結果。</p>
          </div>
        </details>
        <details className="help-menu account-menu">
          <summary><span className="account-name" title={userName}>{userName}</span><span aria-hidden="true">▾</span></summary>
          <div className="help-content account-dropdown">
            {testPermission.canManageAccounts && (
              <button className="btn btn-secondary" type="button" onClick={(event) => {
                event.currentTarget.closest("details").open = false;
                onManageAccounts();
              }}>帳號管理</button>
            )}
            <button className="btn btn-secondary" type="button" onClick={onLogout}>登出</button>
          </div>
        </details>
      </div>
    </header>
  );
}
