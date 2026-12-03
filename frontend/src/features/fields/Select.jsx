// 欄位範本下拉選單，分成「系統範本」與「我的範本」兩組。
//
// 系統範本由 API 載入，與我的範本一起由上一層傳入。

// label 傳 null 可以只留下拉選單，給頂部工具列用（那裡的標題自己畫）。
export default function Select({ presetId, customPresets, systemPresets, loading, onChange, label = "欄位範本", disabled = false }) {
  return (
    <div className="field-preset">
      {label && <label htmlFor="fieldPreset">{label}</label>}

      <select
        id="fieldPreset"
        value={presetId}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
      >
        <option value="">{loading ? "系統範本載入中..." : "選擇欄位範本"}</option>

        <optgroup label="系統範本">
          {systemPresets.map((preset) => (
            <option key={preset.id} value={preset.id}>
              {preset.name}
            </option>
          ))}
        </optgroup>

        {/* 存過範本才會出現這一組 */}
        {customPresets.length > 0 && (
          <optgroup label="我的範本">
            {customPresets.map((preset) => (
              <option key={preset.id} value={preset.id}>
                {preset.name}
              </option>
            ))}
          </optgroup>
        )}
      </select>
    </div>
  );
}
