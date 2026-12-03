// 保留原文；無法辨識的回應不臆測欄位值。
export function normalizeResult(message, selectedFields) {
  const raw = typeof message === "string" ? message : JSON.stringify(message ?? "");
  let parsed;
  try {
    parsed = typeof message === "string"
      ? JSON.parse(message.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, ""))
      : message;
  } catch { /* 保留非 JSON 原文，供人工編輯。 */ }

  let entries = [];
  const candidate = parsed?.fields ?? parsed;
  if (Array.isArray(candidate) && candidate.every(item =>
    item && typeof item.name === "string" && Object.hasOwn(item, "value"))) {
    entries = candidate.map(item => [item.name, item.value]);
  } else if (candidate && typeof candidate === "object" && !Array.isArray(candidate)) {
    entries = Object.entries(candidate);
  }
  const values = new Map(entries);
  const names = [...new Set([...selectedFields, ...values.keys()])];
  const structured = entries.length > 0;
  return {
    raw,
    structured,
    fields: names.map(name => {
      const value = values.get(name);
      return { name, value: value == null ? "" : typeof value === "string" ? value : JSON.stringify(value) };
    }),
  };
}

export function buildExport({ fileName, fields, raw, structured }) {
  return JSON.stringify({ file_name: fileName, fields, ...(!structured ? { raw_response: raw } : {}) }, null, 2);
}

// 辨識 API 直接回傳欄位 map；先轉成列表，避免名為 fields 的欄位被當成包裝層。
export function normalizeExtractionResult(result, selectedFields) {
  const fields = Object.entries(result).map(([name, value]) => ({ name, value }));
  return normalizeResult({ fields }, selectedFields);
}
