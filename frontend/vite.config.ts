import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

// Derlenen dosyalar FastAPI'nin /app altından sunulur; geliştirmede API isteği 8060'a gider.
export default defineConfig({
  base: "/app/",
  plugins: [react(), tailwindcss()],
  server: { proxy: { "/api": "http://127.0.0.1:8060" } },
});
