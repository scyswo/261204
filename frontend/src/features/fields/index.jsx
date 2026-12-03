// 欄位設定的內容區塊：使用欄位範本 / 自訂欄位，兩種模式二選一。
//
// 改版後這一塊顯示在「欄位設定」Modal 裡，不再是工作區上的一張卡片。
// 狀態統一由 useFieldSettings 保管（見該檔案的說明），這裡只負責排版與轉接事件。
//
// 不管欄位是從範本選出來的，還是使用者自己打的，最後都收斂成同一份
// selectedFields（字串陣列），送給後端解析文件時完全不需要知道來源。

import ModeToggle from "./ModeToggle.jsx";
import TemplateMode from "./TemplateMode.jsx";
import CustomMode from "./CustomMode.jsx";

export default function Fields({ settings, selectedFields }) {
  const {
    fieldMode, selectedTemplateId, customFieldText,
    customPresets, systemPresets,
    isSystemPreset, selectedCustomPreset,
    changeFieldMode, selectTemplate,
    removeTemplateField, addTemplateField,
    changeCustomText, removeCustomField,
  } = settings;

  return (
    <section className="fields-section">
      <ModeToggle mode={fieldMode} onChange={changeFieldMode} variant="tabs" />

      {fieldMode === "template" ? (
        <TemplateMode
          presetId={selectedTemplateId}
          customPresets={customPresets.presets}
          systemPresets={systemPresets.presets}
          canAddField={!isSystemPreset}
          loading={systemPresets.loading}
          loadError={systemPresets.error}
          onRetry={systemPresets.retry}
          fields={selectedFields}
          onSelectTemplate={selectTemplate}
          onRemoveField={removeTemplateField}
          onAddField={addTemplateField}
          selectedCustomPreset={selectedCustomPreset}
          onUpdateFields={() => customPresets.updateFields(selectedTemplateId, selectedFields)}
          onRename={(name) => customPresets.rename(selectedTemplateId, name)}
          onDelete={() => {
            const result = customPresets.remove(selectedTemplateId);

            // 範本沒了，下拉選單退回未選擇；畫面上的欄位保留，不要讓使用者白做工
            if (result.ok) selectTemplate("");

            return result;
          }}
        />
      ) : (
        <CustomMode
          text={customFieldText}
          fields={selectedFields}
          onTextChange={changeCustomText}
          onRemoveField={removeCustomField}
        />
      )}
    </section>
  );
}
