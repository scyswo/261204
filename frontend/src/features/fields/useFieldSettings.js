// 欄位設定的狀態與操作，從原本的 index.jsx 抽出來。
//
// 抽出的原因：改版後「欄位範本下拉」在頂部工具列，「欄位設定」的細部操作在 Modal，
// 兩邊看的是同一份狀態，所以不能再由某個元件自己保管。
//
// 本次要解析的欄位（selectedFields）仍然放在 App.jsx，
// 因為開始辨識那一段也要讀它；這裡只保管「使用者是怎麼選出這份欄位的」。

import { useState } from "react";

import useSystemPresets from "./useSystemPresets.js";
import usePresets from "./usePresets.js";
import { parseFields } from "./parseFields.js";

export default function useFieldSettings({ selectedFields, onFieldsChange }) {
  // "template"：用下拉選單挑範本；"custom"：自己打欄位。預設用範本。
  const [fieldMode, setFieldMode] = useState("template");

  // 範本模式下拉選單選到哪個範本
  const [selectedTemplateId, setSelectedTemplateId] = useState("");

  // 自訂欄位模式的原始輸入文字；本次欄位由這段文字解析而來
  const [customFieldText, setCustomFieldText] = useState("");

  const customPresets = usePresets();
  const systemPresets = useSystemPresets();

  const allPresets = [...systemPresets.presets, ...customPresets.presets];
  const isSystemPreset = systemPresets.presets.some(
    (preset) => preset.id === selectedTemplateId,
  );

  // 目前選到的如果是「我的範本」，才可以更新、改名、刪除
  const selectedCustomPreset = customPresets.presets.find(
    (preset) => preset.id === selectedTemplateId,
  );

  // 工具列要顯示目前選到的範本名稱
  const selectedPresetName =
    allPresets.find((preset) => preset.id === selectedTemplateId)?.name ?? "";

  function changeFieldMode(nextMode) {
    if (nextMode === fieldMode) return;

    // 從範本切去自訂欄位時，把目前的欄位帶過去讓使用者接著編輯，
    // 而不是給一片空白的 textarea
    if (nextMode === "custom" && !customFieldText.trim() && selectedFields.length > 0) {
      setCustomFieldText(selectedFields.join(", "));
    }

    setFieldMode(nextMode);
  }

  // 從下拉選單選一個範本：整份欄位換成範本的內容
  function selectTemplate(nextTemplateId) {
    setSelectedTemplateId(nextTemplateId);

    const preset = allPresets.find((item) => item.id === nextTemplateId);

    // 複製一份，避免動到範本本身
    onFieldsChange(preset ? [...preset.fields] : []);
  }

  // 範本模式刪除一個 tag：只改本次要解析的欄位，不動範本本身
  function removeTemplateField(field) {
    onFieldsChange(selectedFields.filter((item) => item !== field));
  }

  // 範本模式新增一個 tag：一樣只改本次要解析的欄位
  function addTemplateField(field) {
    if (isSystemPreset || !field || selectedFields.includes(field)) return;

    onFieldsChange([...selectedFields, field]);
  }

  // 自訂欄位模式：textarea 內容一變就直接在前端重新拆成欄位清單
  function changeCustomText(text) {
    setCustomFieldText(text);
    onFieldsChange(parseFields(text));
  }

  // 自訂欄位模式刪除一個 tag：欄位清單跟 textarea 都要同步更新，
  // 不然使用者再打字時，textarea 重新解析又會把剛刪掉的欄位生出來
  function removeCustomField(field) {
    const nextFields = selectedFields.filter((item) => item !== field);

    onFieldsChange(nextFields);
    setCustomFieldText(nextFields.join(", "));
  }

  // 「欄位設定」Modal 打開時先拍一份快照，按「取消」就整份還原。
  // 這樣 Modal 裡的操作可以照舊即時反映在畫面上，不必另外做一套草稿欄位。
  function snapshot() {
    return { fieldMode, selectedTemplateId, customFieldText, fields: selectedFields };
  }

  function restore(saved) {
    setFieldMode(saved.fieldMode);
    setSelectedTemplateId(saved.selectedTemplateId);
    setCustomFieldText(saved.customFieldText);
    onFieldsChange(saved.fields);
  }

  // 換辨識模式或重新上傳時，欄位設定要整個回到初始狀態
  function reset() {
    setFieldMode("template");
    setSelectedTemplateId("");
    setCustomFieldText("");
  }

  return {
    fieldMode, selectedTemplateId, customFieldText,
    customPresets, systemPresets,
    isSystemPreset, selectedCustomPreset, selectedPresetName,
    changeFieldMode, selectTemplate,
    removeTemplateField, addTemplateField,
    changeCustomText, removeCustomField,
    snapshot, restore, reset,
  };
}
