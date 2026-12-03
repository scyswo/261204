// 預覽工具列：縮放與適合畫面控制。
// PDF 用 pdf.js 重新以新的比例畫到 canvas 上；圖片則是直接改 <img> 的寬度。
// 拖曳平移還沒做，放大後靠容器本身的捲軸移動。

import Icon from "../../components/Icon.jsx";

export default function PreviewToolbar({
  zoomPercent,
  onZoomIn,
  onZoomOut,
  onFit,
  canZoomIn = false,
  canZoomOut = false,
}) {
  return (
    <div
      className="preview-toolbar"
      role="group"
      aria-label="預覽工具"
    >
      <button
        className="icon-button"
        onClick={onZoomOut}
        disabled={!canZoomOut}
        aria-label="縮小"
      >
        <Icon name="minus" size={16} />
      </button>
      <span className="zoom-label">{`${zoomPercent}%`}</span>
      <button
        className="icon-button"
        onClick={onZoomIn}
        disabled={!canZoomIn}
        aria-label="放大"
      >
        <Icon name="plus" size={16} />
      </button>
      <span className="toolbar-divider" />
      <button className="icon-button" disabled aria-label="拖曳">
        <Icon name="move" size={16} />
      </button>
      <button className="icon-button fit-button" onClick={onFit}>
        <Icon name="fit" size={16} />
        適合畫面
      </button>
    </div>
  );
}
