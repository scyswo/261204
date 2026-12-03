// 最外層外殼：用網址路徑分「登入頁」跟「發票辨識工作區」兩個畫面
import { useEffect, useState } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { useIsAuthenticated, useMsal } from "@azure/msal-react";

import AIChatButton from "./components/AIChatButton.jsx";
import Header from "./layout/Header.jsx";
import Workspace from "./layout/Workspace.jsx";
import LoginPage from "./features/auth/LoginPage.jsx";
import { uploadDocument, createExtraction, createFullTextExtraction } from "./api/documents.js";
import { normalizeExtractionResult } from "./features/result/normalize.js";
import { loginRequest } from "./auth/msalConfig.js";
import useUserProfile from "./features/auth/useUserProfile.js";
import useFieldSettings from "./features/fields/useFieldSettings.js";
import AccountManagement from "./features/auth/AccountManagement.jsx";

const WORKSPACE_PATH = "/invoice_recognition";

// ─── 臨時假資料，確認 UI 用，Agent 的一般文件辨識 skill 上線後整段刪除 ───
// 刪除範圍：這個常數 + handleExtract 裡標著 USE_MOCK_FULL_TEXT 的分支
const USE_MOCK_FULL_TEXT = true;
const MOCK_FULL_TEXT = {
  page_count: 2,
  response_id: null,
  pages: [
    {
      page_number: 1,
      markdown: [
        "# 專案合作備忘錄",
        "",
        "**文件編號：** 2024-001",
        "**日期：** 2024 年 3 月 15 日",
        "**甲方：** 智慧科技股份有限公司",
        "**乙方：** 未來創新顧問有限公司",
        "",
        "為促進雙方在人工智慧技術領域之合作，特訂立本合作備忘錄（以下簡稱「本備忘錄」），以資遵循。",
        "",
        "## 一、合作目的",
        "",
        "1. 共同推動 AI 應用技術之研究與發展。",
        "2. 促進雙方資源共享與技術交流。",
        "3. 探索未來可能的商業合作機會。",
      ].join("\n"),
      text: [
        "專案合作備忘錄",
        "文件編號：2024-001",
        "日期：2024 年 3 月 15 日",
        "甲方：智慧科技股份有限公司",
        "乙方：未來創新顧問有限公司",
        "為促進雙方在人工智慧技術領域之合作，特訂立本合作備忘錄（以下簡稱「本備忘錄」），以資遵循。",
        "一、合作目的",
        "1. 共同推動 AI 應用技術之研究與發展。",
        "2. 促進雙方資源共享與技術交流。",
        "3. 探索未來可能的商業合作機會。",
      ].join("\n"),
    },
    {
      page_number: 2,
      markdown: [
        "## 二、合作內容",
        "",
        "1. 共同進行技術研究與市場分析。",
        "2. 定期舉辦交流會議與教育訓練。",
        "3. 共享研發資源，推動試點專案合作。",
        "",
        "## 三、保密條款",
        "",
        "雙方對於本合作過程中所知悉之對方機密資訊負有保密義務，未經對方書面同意，不得向第三方揭露。",
        "",
        "| 項目 | 期間 | 負責單位 |",
        "| --- | --- | --- |",
        "| 技術研究 | 2024 Q2 | 研發部 |",
        "| 市場分析 | 2024 Q3 | 業務部 |",
      ].join("\n"),
      text: [
        "二、合作內容",
        "1. 共同進行技術研究與市場分析。",
        "2. 定期舉辦交流會議與教育訓練。",
        "3. 共享研發資源，推動試點專案合作。",
        "三、保密條款",
        "雙方對於本合作過程中所知悉之對方機密資訊負有保密義務，未經對方書面同意，不得向第三方揭露。",
        "項目 期間 負責單位",
        "技術研究 2024 Q2 研發部",
        "市場分析 2024 Q3 業務部",
      ].join("\n"),
    },
  ],
};
// ─── 臨時假資料結束 ───

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<LoginRoute />} />
      <Route path={WORKSPACE_PATH} element={<InvoiceRecognitionPage />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

// UI-07：登入頁。已經登入的話直接跳去工作區，不用再看到登入畫面
function LoginRoute() {
  const { instance } = useMsal();
  const isAuthenticated = useIsAuthenticated();

  if (isAuthenticated) {
    return <Navigate to={WORKSPACE_PATH} replace />;
  }

  function handleLogin() {
    // 整頁導轉去 Microsoft 登入，登入完會被導回網站根目錄，
    // 由 MsalProvider 自動處理回來的結果（見 main.jsx）
    return instance.loginRedirect(loginRequest);
  }

  return <LoginPage onLogin={handleLogin} />;
}

// 發票辨識工作區（上傳／欄位設定／辨識），掛在 /invoice_recognition
function InvoiceRecognitionPage() {
  const { instance } = useMsal();
  const isAuthenticated = useIsAuthenticated();

  const account = instance.getActiveAccount() || instance.getAllAccounts()[0];
  const accountId = isAuthenticated ? account?.homeAccountId : null;
  const testPermission = useUserProfile(accountId);
  const [managingAccount, setManagingAccount] = useState(null);

  // 「欄位設定」Modal 是否打開；工具列的按鈕負責開它
  const [isFieldSettingsOpen, setIsFieldSettingsOpen] = useState(false);
  useEffect(() => {
    if (!testPermission.canManageAccounts) setManagingAccount(null);
  }, [accountId, testPermission.canManageAccounts]);

  // 目前選到的檔案。上傳區、預覽區、開始辨識三邊都要用，
  // 它們是兄弟元件沒辦法互相拿資料，所以放在共同的上一層。
  const [selectedFile, setSelectedFile] = useState(null);

  // 這次要用哪一種辨識：invoice 走欄位擷取，general 解析整份文件的逐頁內容。
  // 兩種模式共用上傳與預覽，差別在要不要先設定欄位、以及由哪個結果面板呈現。
  const [recognitionMode, setRecognitionMode] = useState("invoice");

  // 這次要辨識的欄位清單。欄位設定區負責改它，開始辨識要讀它。
  // 一般文件辨識用不到，維持空陣列。
  const [selectedFields, setSelectedFields] = useState([]);

  // 使用者是怎麼選出這份欄位的（範本／自訂、選到哪個範本、輸入了什麼）。
  // 工具列的範本下拉與「欄位設定」Modal 看的是同一份狀態。
  const fieldSettings = useFieldSettings({
    selectedFields,
    onFieldsChange: handleFieldsChange,
  });

  // 後端給的文件編號。上傳成功才有，換檔案就要作廢
  const [documentId, setDocumentId] = useState(null);

  // 開始辨識後要顯示的訊息
  const [extractMessage, setExtractMessage] = useState("");

  // 正在跑辨識。按鈕要鎖住，不然使用者會連按好幾次
  const [isExtracting, setIsExtracting] = useState(false);
  const [extractionStarted, setExtractionStarted] = useState(false);

  // 辨識結果（已轉成可編輯欄位，並保留原始文字）。
  // 手動編輯與 AI 對話都會改它，所以放在這一層當唯一資料來源，
  // 不能讓結果面板自己留一份，否則 AI 看到的會是使用者修改前的版本。
  const [extractResult, setExtractResult] = useState(null);

  // 一般文件辨識的結果：{ pages: [{ page_number, markdown, text }], page_count }。
  // 與發票辨識的 extractResult 分開存，兩種結果形狀不同，也不會同時存在。
  const [fullTextResult, setFullTextResult] = useState(null);

  // 使用者是否已確認本次結果；確認後才能匯出，任何修改都要打回未確認。
  const [resultConfirmed, setResultConfirmed] = useState(false);

  // 辨識那一輪在 LibreChat 留下的對話 id。AI 助手只能延續這段對話
  // （文件只在辨識時送過一次），所以沒有它就不能提問。
  const [chatResponseId, setChatResponseId] = useState(null);

  // AI 對話讀寫的就是結果面板同一份欄位，不另外留副本。
  function handleResultFieldsChange(fields) {
    handleResultChange({ ...extractResult, fields });
  }

  // 還沒登入不能待在這個畫面，導回登入頁
  if (!isAuthenticated) {
    return <Navigate to="/" replace />;
  }

  function handleLogout() {
    const account = instance.getActiveAccount();
    return instance.logoutRedirect({ account });
  }

  // 換檔案時，上一份的 document_id 與辨識結果都要清掉，
  // 不然會拿舊的編號去辨識新檔案
  function handleFileSelected(file) {
    if (isExtracting || extractionStarted) return;
    setSelectedFile(file);
    setDocumentId(null);
    setExtractResult(null);
    setFullTextResult(null);
    setResultConfirmed(false);
    setExtractMessage("");
    // 換檔案等於換一份文件，舊對話談的不是這一份，不能讓助手接著用。
    setChatResponseId(null);
  }

  function handleReupload() {
    if (isExtracting) return;
    setSelectedFile(null);
    setSelectedFields([]);
    setDocumentId(null);
    setExtractResult(null);
    setFullTextResult(null);
    setResultConfirmed(false);
    setExtractMessage("");
    setChatResponseId(null);
    setExtractionStarted(false);
    fieldSettings.reset();
    setIsFieldSettingsOpen(false);
  }

  function handleFieldsChange(fields) {
    if (!extractionStarted) setSelectedFields(fields);
  }

  // 手動編輯與 AI 修改都走這裡，確保任何變更都會讓「已確認」失效。
  function handleResultChange(next) {
    setExtractResult(next);
    setResultConfirmed(false);
  }

  // 「清空結果」：只清畫面上的辨識結果，檔案與 document_id 都留著，
  // 使用者不用重新上傳就能再按一次「開始辨識」
  function handleClearResult() {
    setExtractResult(null);
    setFullTextResult(null);
    setResultConfirmed(false);
    setExtractMessage("");
  }

  // 切換辨識模式。兩種模式的結果形狀與對話都不一樣，不能混著留，
  // 所以切換等於重來一輪；但檔案與 document_id 留著，
  // 同一份文件不必重新上傳，換完模式直接再按一次「開始辨識」就好。
  function handleModeChange(nextMode) {
    if (isExtracting || nextMode === recognitionMode) return;

    // 已經有結果才需要問；還沒辨識過就直接切，不要沒事跳視窗。
    if (
      (extractResult || fullTextResult) &&
      !window.confirm("切換辨識模式會清除目前的辨識結果，確定要切換嗎？")
    ) {
      return;
    }

    setRecognitionMode(nextMode);
    setExtractResult(null);
    setFullTextResult(null);
    setResultConfirmed(false);
    setExtractMessage("");
    // 對話是跟著辨識那一輪走的，換模式就接不上了。
    setChatResponseId(null);
    // 回到「還沒開始辨識」，欄位設定與換檔才會重新開放。
    setExtractionStarted(false);
    setSelectedFields([]);
    fieldSettings.reset();
    setIsFieldSettingsOpen(false);
  }

  // UI-04：上傳 → 辨識，兩支 API 串起來。
  async function handleExtract() {
    if (isExtracting || !selectedFile) return;
    // 發票辨識一定要有欄位；一般文件辨識不需要欄位，有檔案就能跑。
    if (recognitionMode === "invoice" && selectedFields.length === 0) return;
    setExtractionStarted(true);
    setIsExtracting(true);
    setResultConfirmed(false);

    try {
      // 同一個檔案重複按時不要重傳，直接用上次拿到的編號
      let id = documentId;

      if (!id) {
        setExtractMessage("正在上傳文件…");

        const uploaded = await uploadDocument(selectedFile);

        id = uploaded.document_id;
        setDocumentId(id);
      }

      setExtractMessage("正在辨識，需要一點時間…");

      if (recognitionMode === "general") {
        // USE_MOCK_FULL_TEXT：臨時假資料分支，skill 上線後連同上方常數一起刪除
        const result = USE_MOCK_FULL_TEXT
          ? await new Promise((resolve) => setTimeout(() => resolve(MOCK_FULL_TEXT), 800))
          // 一般文件辨識不指定欄位，後端直接回整份文件的逐頁內容。
          : await createFullTextExtraction({ documentId: id });

        setFullTextResult(result);
        setChatResponseId(result.response_id ?? null);
      } else {
        const result = await createExtraction({
          documentId: id,
          fields: selectedFields,
        });

        setExtractResult(normalizeExtractionResult(result.fields, selectedFields));
        setChatResponseId(result.response_id ?? null);
      }

      setExtractMessage("辨識完成");
    } catch (error) {
      // 後端的 detail 或連線錯誤都會走到這裡
      setExtractMessage(`辨識失敗：${error.message}`);
    } finally {
      setIsExtracting(false);
    }
  }

  return (
    <div id="appShell" className="is-active">
      <div className="recognition-workspace">
      {/* 上面的頁首 */}
      <Header
        userName={instance.getActiveAccount()?.name || instance.getAllAccounts()[0]?.name || instance.getAllAccounts()[0]?.username || "使用者"}
        onLogout={handleLogout}
        testPermission={testPermission}
        onManageAccounts={() => setManagingAccount(accountId)}
        onReupload={handleReupload}
        canReupload={Boolean(selectedFile)}
        isExtracting={isExtracting}
      />

      {/* 欄位工具列與文件／結果雙欄工作區 */}
      <Workspace
        recognitionMode={recognitionMode}
        onRecognitionModeChange={handleModeChange}
        fullTextResult={fullTextResult}
        selectedFile={selectedFile}
        onFileSelected={handleFileSelected}
        selectedFields={selectedFields}
        fieldSettings={fieldSettings}
        isFieldSettingsOpen={isFieldSettingsOpen}
        onOpenFieldSettings={() => setIsFieldSettingsOpen(true)}
        onCloseFieldSettings={() => setIsFieldSettingsOpen(false)}
        extractionStarted={extractionStarted}
        extractMessage={extractMessage}
        isExtracting={isExtracting}
        onExtract={handleExtract}
        extractResult={extractResult}
        onResultChange={handleResultChange}
        resultConfirmed={resultConfirmed}
        onResultConfirmedChange={setResultConfirmed}
        onClearResult={handleClearResult}
      />

      </div>

      {testPermission.canManageAccounts && managingAccount === accountId && (
        <AccountManagement
          key={`account-management:${accountId}`}
          currentUserOid={testPermission.oid}
          onClose={() => setManagingAccount(null)}
          onPermissionChanged={testPermission.updateProfile}
        />
      )}
      <AIChatButton key={`ai-chat:${accountId}:${recognitionMode}`} documentId={documentId} responseId={chatResponseId} resultFields={extractResult?.fields ?? null} onResultFieldsChange={handleResultFieldsChange} />
    </div>
  );
}
