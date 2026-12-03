// 一般文件辨識的結果面板：逐頁呈現整份文件的內容。
//
// 與發票辨識的 Panel.jsx 是兩種不同的東西，所以分成兩個檔案：
// 那邊是「校對欄位」，可以編輯、確認、匯出；這裡是「閱讀全文」，唯讀，
// 使用者要的是看完整內容並把它複製走。
//
// 每一頁後端都給了 markdown 與 text 兩份，文字相同、只差結構標記。
// 檢視模式是整個面板共用一份狀態，不是每頁各自記一份，
// 否則使用者切了第一頁，往下捲還要再切一次。

import { useEffect, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import remarkBreaks from "remark-breaks";

import Icon from "../../components/Icon.jsx";
import EmptyState from "../../components/EmptyState.jsx";

// 表格包一層可水平捲動的容器：欄位多或內容長時，讓表格自己捲，
// 而不是把整張卡片撐破、連帶把頁面推出水平捲軸。
const MARKDOWN_COMPONENTS = {
  table: (props) => (
    <div className="fulltext-table-scroll">
      <table {...props} />
    </div>
  ),
};

const VIEWS = [
  { id: "markdown", label: "格式化內容（Markdown）" },
  { id: "text", label: "原始文字" },
];

// 複製到剪貼簿。非 HTTPS 或舊瀏覽器沒有 navigator.clipboard，
// 這種情況回報失敗，不要讓按鈕假裝成功。
async function copyToClipboard(content) {
  try {
    await navigator.clipboard.writeText(content);
    return true;
  } catch {
    return false;
  }
}

// 「複製全部」與「複製此頁」共用同一顆按鈕，只有文字與複製內容不同。
function CopyButton({ label, content, className = "btn btn-secondary" }) {
  const [state, setState] = useState("idle");

  // 複製成功的提示只是暫時的，兩秒後自己收回去
  useEffect(() => {
    if (state === "idle") return undefined;
    const timer = setTimeout(() => setState("idle"), 2000);
    return () => clearTimeout(timer);
  }, [state]);

  async function handleClick() {
    setState((await copyToClipboard(content)) ? "copied" : "failed");
  }

  return (
    <button type="button" className={className} onClick={handleClick}>
      <Icon name={state === "copied" ? "check" : "copy"} size={16} />
      {state === "copied" ? "已複製" : state === "failed" ? "複製失敗" : label}
    </button>
  );
}

function Page({ page, view }) {
  const [isOpen, setIsOpen] = useState(true);
  const content = view === "markdown" ? page.markdown : page.text;

  return (
    <section className="fulltext-page">
      <header className="fulltext-page-header">
        <button
          type="button"
          className="fulltext-page-toggle"
          aria-expanded={isOpen}
          onClick={() => setIsOpen((current) => !current)}
        >
          <Icon name="chevronDown" size={16} className={isOpen ? "" : "is-collapsed"} />
          Page {page.page_number}
        </button>
        {/* 複製的是目前檢視的版本：看 Markdown 就複製原始碼，看原始文字就複製純文字 */}
        <CopyButton label="複製此頁" content={content} className="btn btn-ghost" />
      </header>

      {isOpen && (
        <div className="fulltext-page-body">
          {!content.trim() ? (
            <p className="section-description">這一頁沒有可辨識的內容。</p>
          ) : view === "markdown" ? (
            <div className="fulltext-markdown">
              {/* react-markdown 預設不解析原始 HTML，辨識結果不會變成可執行的標記。
                  remarkBreaks 讓單個換行就是換行——OCR 出來的文件，換行本身有意義
                  （地址、條列、表頭），不該照 Markdown 的預設被併成同一段。 */}
              <ReactMarkdown
                remarkPlugins={[remarkGfm, remarkBreaks]}
                components={MARKDOWN_COMPONENTS}
              >
                {content}
              </ReactMarkdown>
            </div>
          ) : (
            <pre className="fulltext-raw">{content}</pre>
          )}
        </div>
      )}
    </section>
  );
}

export default function FullTextPanel({ result, isExtracting }) {
  const [view, setView] = useState("markdown");
  const pages = result?.pages ?? [];
  const pageCount = result?.page_count ?? pages.length;

  // 整份文件的複製內容：依頁序串起來，中間用頁碼分隔，貼出去才看得出分頁
  const allContent = pages
    .map((page) => `Page ${page.page_number}\n${view === "markdown" ? page.markdown : page.text}`)
    .join("\n\n");

  return (
    <aside className="right-panel workspace-card" aria-label="文件辨識結果" aria-busy={isExtracting}>
      <div className="result-header">
        <div>
          <h2 className="section-title"><Icon name="document" />文件辨識結果</h2>
          <p className="section-description">
            {result
              ? `已完成辨識，以下為文件完整內容（共 ${pageCount} 頁）`
              : "辨識完成後，這裡會顯示文件的完整內容"}
          </p>
        </div>
        {result && (
          <div className="result-header-actions">
            <CopyButton label="複製全部" content={allContent} />
          </div>
        )}
      </div>

      {result && (
        <div className="fulltext-view-toggle field-mode-toggle" role="tablist" aria-label="內容呈現方式">
          {VIEWS.map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={view === item.id}
              className={view === item.id ? "field-mode-toggle-item is-active" : "field-mode-toggle-item"}
              onClick={() => setView(item.id)}
            >
              {item.label}
            </button>
          ))}
        </div>
      )}

      <div className="result-content">
        {isExtracting ? (
          <EmptyState loading title="辨識中…"><p>正在解析文件的完整內容，請稍候片刻。</p></EmptyState>
        ) : !result ? (
          <EmptyState icon="result" title="等待辨識結果"><p>上傳文件並點擊「開始辨識」後，<br />即可在這裡檢視文件的完整內容。</p></EmptyState>
        ) : (
          <div className="result-reveal">
            {pages.map((page) => <Page key={page.page_number} page={page} view={view} />)}
          </div>
        )}
      </div>
    </aside>
  );
}
