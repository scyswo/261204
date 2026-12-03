import { useEffect, useState } from "react";

import { fetchFieldPresets } from "../../api/fields.js";

export default function useSystemPresets() {
  const [presets, setPresets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError("");

    fetchFieldPresets({ signal: controller.signal })
      .then((items) => {
        if (!controller.signal.aborted) {
          setPresets(items.filter((preset) => preset.is_system));
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setError("無法載入系統範本，請重試。");
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [attempt]);

  return { presets, loading, error, retry: () => setAttempt((value) => value + 1) };
}
