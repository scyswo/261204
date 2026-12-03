// 「我的範本」的狀態，以及新增、更新欄位、改名、刪除。
//
// 畫面元件只要拿 presets 和四個動作，不需要知道範本存在哪裡。
// 換成存後端時這裡跟著 storage.js 一起改，畫面不用動。
//
// 四個動作都回 { ok, text }：
//   ok   有沒有成功，呼叫的人用它決定要不要收起表單
//   text 要顯示給使用者看的訊息

import { useState } from "react";

import { loadPresets, savePresets } from "./storage.js";

// 存不進瀏覽器時，四個動作共用的同一句話
const SAVE_FAILED = {
  ok: false,
  text: "這個瀏覽器不允許儲存，這次的變更沒有存起來。"
};

export default function usePresets() {
  // 使用者自己存的範本清單，一開始從瀏覽器讀回來
  const [presets, setPresets] = useState(loadPresets);

  // 寫回瀏覽器，成功才更新畫面上的清單。
  // 順序很重要：存失敗時畫面要維持原樣，不能讓使用者以為改成功了。
  function persist(nextPresets) {
    if (!savePresets(nextPresets)) {
      return false;
    }

    setPresets(nextPresets);
    return true;
  }

  // 把目前欄位存成一個新範本。
  // 成功時連新範本一起回傳，讓呼叫的人可以把下拉選單切過去。
  function addPreset(name, fields) {
    // 用時間當 id，確保每次存的都不會撞名。
    // fields 要複製一份，之後改欄位才不會連已經存好的範本一起被改到。
    const newPreset = {
      id: `custom-${Date.now()}`,
      name,
      fields: [...fields]
    };

    if (!persist([...presets, newPreset])) {
      return SAVE_FAILED;
    }

    return { ok: true, text: `已儲存範本「${name}」。`, preset: newPreset };
  }

  // 把某個範本的欄位換成目前畫面上的欄位
  function updateFields(presetId, fields) {
    const target = presets.find((preset) => preset.id === presetId);

    const nextPresets = presets.map((preset) =>
      preset.id === presetId ? { ...preset, fields: [...fields] } : preset
    );

    if (!persist(nextPresets)) {
      return SAVE_FAILED;
    }

    return { ok: true, text: `已更新範本「${target.name}」的欄位。` };
  }

  // 改某個範本的名字
  function rename(presetId, name) {
    const nextPresets = presets.map((preset) =>
      preset.id === presetId ? { ...preset, name } : preset
    );

    if (!persist(nextPresets)) {
      return SAVE_FAILED;
    }

    return { ok: true, text: `已改名為「${name}」。` };
  }

  // 刪掉某個範本
  function remove(presetId) {
    const target = presets.find((preset) => preset.id === presetId);

    const nextPresets = presets.filter((preset) => preset.id !== presetId);

    if (!persist(nextPresets)) {
      return SAVE_FAILED;
    }

    return {
      ok: true,
      text: `已刪除範本「${target.name}」，欄位仍保留在畫面上。`
    };
  }

  return { presets, addPreset, updateFields, rename, remove };
}
