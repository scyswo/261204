import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import { cpSync, mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";

// PDF.js requests these resources by filename. Serve the installed version's
// files locally in development and include them in production builds.
function preparePdfResources() {
  for (const directory of ["cmaps", "standard_fonts", "wasm", "iccs"]) {
    const source = fileURLToPath(new URL(`./node_modules/pdfjs-dist/${directory}`, import.meta.url));
    const destination = fileURLToPath(new URL(`./public/pdfjs/${directory}`, import.meta.url));
    mkdirSync(destination, { recursive: true });
    cpSync(source, destination, { recursive: true });
  }
}

export default defineConfig(({ mode }) => {
  preparePdfResources();
  // 第三個參數是空字串，代表連沒有 VITE_ 前綴的變數也讀進來。
  // 這些只給下面的 Node 端程式用，不會進到瀏覽器。
  const env = loadEnv(mode, process.cwd(), "");

  // FastAPI 後端的位址。不在同一台時在 .env 加 BACKEND_BASE_URL 覆蓋
  const backendBaseUrl = env.BACKEND_BASE_URL || "http://127.0.0.1:8888";

  return {
    plugins: [react()],
    server: {
      host: true,
      port: 5100,

      proxy: {
        // 為什麼要 proxy：前端在 :5100，後端在 :8888，瀏覽器視為兩個不同來源，
        // 直接打會被 CORS 擋掉。改成前端只打自己的 :5100，
        // 由 Vite 在 Node 端轉送到後端，瀏覽器就不知道有跨來源這件事。
        //
        // 只轉 /api/v1，不轉整個 /api，
        // 因為 /api/field-presets（見 src/api/fields.js）後端還沒有這支，
        // 轉過去也只會 404。
        "/api/v1": {
          target: backendBaseUrl,
          changeOrigin: true
        }
      }
    }
  };
});
