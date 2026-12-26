import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig({
  plugins: [react(), VitePWA({
    registerType: "autoUpdate",
    manifest: {
      name: "SANKET",
      short_name: "SANKET",
      theme_color: "#14213d",
      background_color: "#f7f9fc",
      display: "standalone",
      icons: [{ src: "icon.svg", sizes: "any", type: "image/svg+xml" }],
    },
    includeAssets: ["icon.svg"],
  })],
  server: {
    proxy: {
      "/stt": {
        target: "http://127.0.0.1:8001",
        changeOrigin: true,
        ws: true,
        rewrite: path => path.replace(/^\/stt/, ""),
      },
    },
  },
});
