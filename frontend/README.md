# 文件辨識系統 — 前端

- React + Vite
- 以 Microsoft Entra ID 登入，上傳 PDF / 圖片後選擇辨識模式
- 由後端交給 LibreChat Agent 處理，結果呈現在右側面板
- 登入後的工作區路徑為 `/invoice_recognition`

## 辨識模式

畫面最上方的「辨識模式」決定這一輪要做什麼，兩種模式共用上傳、預覽與 AI 助手。

| | 發票辨識 | 一般文件辨識 |
|---|---|---|
| 欄位設定 | 必須先選 | 不需要 |
| 後端端點 | `/documents/extractions` | `/documents/full-text`（⚠️ 尚未實作） |
| 結果面板 | `result/Panel.jsx` | `result/FullTextPanel.jsx` |
| 結果操作 | 編輯、確認、匯出 | 唯讀，逐頁檢視與複製 |
| AI 助手 | 帶欄位，可請它改欄位 | 不帶欄位，純問答 |

一般文件辨識的兩種檢視：

- 每頁回傳 `markdown` 與 `text` 兩份，文字相同、只差結構標記
- 面板上的「格式化內容（Markdown）／原始文字」即在切換這兩份
- 一次取回兩份，切換時不需重新辨識

切換辨識模式：

- 辨識完成後仍可切換，只有辨識進行中會鎖住
- 切換會清除結果與對話
- 保留檔案與 `document_id`，不必重新上傳
- 已有結果時會先跳確認

## ⚠️ 一般文件辨識目前使用假資料

後端還沒有這支功能：

- `POST /api/v1/documents/full-text` **尚未實作**，直接呼叫會 404
- Agent 端的「一般文件辨識」skill 也尚未上線
- 就算端點補上了，skill 沒好之前 Agent 會用發票規則回覆，JSON 不符 schema，後端回 502

所以 `src/App.jsx` 暫時寫死一份假資料，僅供 UI 驗收：

- 辨識結果永遠是同一份「專案合作備忘錄」
- `response_id` 為 `null`，所以**一般模式的 AI 助手是鎖住的** — 這是假資料造成的，非設計如此
- `src/api/documents.js` 的 `createFullTextExtraction()` 保留著，是那支端點的前端對應，後端補上後不用改

前端這一側已經完成，等的是後端端點與 Agent skill。兩者都就緒後移除假資料，改 [`src/App.jsx`](src/App.jsx) 兩處：

1. 刪掉 `// ─── 臨時假資料 ───` 到 `// ─── 臨時假資料結束 ───` 之間的 `USE_MOCK_FULL_TEXT` 與 `MOCK_FULL_TEXT`
2. `handleExtract()` 裡標著 `USE_MOCK_FULL_TEXT` 的三元式改回 `await createFullTextExtraction({ documentId: id })`

其他：

- 把 `USE_MOCK_FULL_TEXT` 改成 `false` 就會走真實 API，但後端端點補上之前只會拿到 404
- 移除後請一併刪掉本節

## 目錄結構

```text
frontend/
├─ vite.config.js            port 5100、/api/v1 轉送到後端、PDF.js 資源
├─ Dockerfile / nginx.conf   Docker 部署，改走同源轉送
└─ src/
   ├─ main.jsx               進入點、MSAL 初始化、樣式載入順序
   ├─ App.jsx                路由與工作區狀態，串起所有 API
   ├─ api/                   後端呼叫，元件不直接 fetch
   ├─ auth/                  MSAL 設定
   ├─ components/            Icon、EmptyState、AIChatButton
   ├─ features/
   │  ├─ mode/               辨識模式切換與說明卡
   │  ├─ fields/             欄位設定，只在發票模式出現
   │  ├─ document/           上傳、預覽、開始辨識
   │  ├─ result/             Panel（發票）、FullTextPanel（一般文件）
   │  ├─ auth/               登入頁、帳號管理
   │  └─ upload/             副檔名白名單
   ├─ layout/                Header、Workspace
   └─ styles/                theme → base → app → login，順序不可反
```

## 啟動

需先啟動後端（見專案根目錄 README）。

```bash
cd frontend
npm install
cp .env.example .env   # 已有則沿用
npm run dev
```

- 開 `http://localhost:5100`
- 其他指令：`npm run build`、`npm run preview`、`npm test`

登入的連線限制：

- Microsoft 登入需要 Web Crypto，**必須使用 `localhost` 或 HTTPS**
- HTTP 的 IP 網址會被 `main.jsx` 擋下並顯示提示頁
- Entra 的 SPA redirect URI 需包含實際使用的網址（程式使用 `window.location.origin`）
- Vite 在遠端主機時先做連接埠轉送：

```bash
ssh -N -L 5100:127.0.0.1:5100 YOUR_USER@<遠端主機>
```

## 環境變數

`.env` 不進版控，複製 `.env.example` 後填寫。

| 變數 | 說明 | 進瀏覽器 |
|---|---|---|
| `VITE_ENTRA_CLIENT_ID` | App Registration 的 Application (client) ID | 是 |
| `VITE_ENTRA_TENANT_ID` | Directory (tenant) ID | 是 |
| `VITE_API_SCOPE` | 完整 scope，如 `api://<backend-client-id>/access_as_user` | 是 |
| `VITE_API_BASE_URL` | 選填，留空走同源 + vite proxy | 是 |
| `BACKEND_BASE_URL` | 選填，只給 `vite.config.js` 決定 proxy 目標，預設 `http://127.0.0.1:8888` | 否 |

- `VITE_` 開頭的變數會被打包進瀏覽器
- 任何密鑰一律只放後端 `.env`

## 架構

API 呼叫：

- 全部集中在 `src/api/`，元件不直接 `fetch`，端點改了只改一處
- 路徑一律寫相對的 `/api/v1/...`
- 開發時由 `vite.config.js` 的 proxy 轉送到 `:8888`，避開 CORS
- Docker 部署由 Nginx 做同源轉送，前端不用改

狀態：

- 集中在 `App.jsx`：檔案、欄位、`document_id`、辨識模式、兩種結果、對話 id
- 辨識結果只有一份，結果面板不得自留副本，否則 AI 助手看到的會是修改前的版本
- 兩種模式的結果分開存（`extractResult` / `fullTextResult`），形狀不同且不會同時存在

樣式：

- 一般文件辨識的樣式集中在 `app.css` 檔尾
- 選擇器一律以 `.recognition-mode-` 或 `.fulltext-` 開頭，不覆寫既有規則
- 維持這個慣例，發票辨識的樣式才不會被波及
- Markdown 由 `react-markdown` + `remark-gfm` 渲染，預設不解析原始 HTML

## 欄位範本

| 類型 | 位置 | 使用者可做 |
|---|---|---|
| 系統範本 | 後端 MSSQL，`user_oid = 'system'` | 僅能選用 |
| 我的範本 | 瀏覽器 `localStorage` 的 `my-field-presets` | 新增、改欄位、改名、刪除 |

- 系統範本載入失敗會顯示重試入口，不會退回前端寫死的清單
- 「我的範本」尚未接後端，因此：
  - 換電腦、換瀏覽器都看不到
  - 換網址也看不到（`localhost` 與 IP 被視為兩個網站）
  - 清除瀏覽器資料即消失
- 後端的 `field-presets` CRUD 已齊備，接上時只需改 `features/fields/usePresets.js` 與 `storage.js`，畫面元件不動

## 待辦

| 項目 | 說明 |
|---|---|
| 後端 `/documents/full-text` 尚未實作 | 前端已備妥，等後端補上 |
| 移除一般文件辨識的假資料 | 見上方專章，端點與 skill 都就緒後第一件事 |
| 「匯出」為預告功能 | 發票模式按下顯示 `comming soon` |
| 「我的範本」未接後端 | 見上節 |
| 複製需要安全環境 | `navigator.clipboard` 在非 HTTPS / 非 localhost 不可用，按鈕顯示「複製失敗」 |
| 沒有 lint | `package.json` 只有 dev / build / preview / test |
