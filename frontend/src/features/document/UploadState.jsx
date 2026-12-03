// 尚未選擇檔案時，中央工作區顯示的唯一上傳入口。
//
// 這裡只管畫面：實際選檔（點擊 / 拖曳）都由上一層 DocumentWorkspace
// 統一處理，這樣拖曳狀態、格式檢查只寫一份，不會有兩份重複邏輯。

import Icon from "../../components/Icon.jsx";

export default function UploadState({ isDragOver, onClick }) {
  return (
    <button
      type="button"
      className={isDragOver ? "upload-box dragover" : "upload-box"}
      onClick={onClick}
    >
      <span className="upload-icon">
        <Icon name="upload" size={28} />
      </span>
      <span className="upload-text">拖曳發票文件至此</span>
      <span className="upload-hint">或</span>
      <span className="upload-choose">選擇檔案</span>
      <span className="supported-formats">支援 PDF · PNG · JPG · JPEG</span>
    </button>
  );
}
