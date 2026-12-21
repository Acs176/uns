import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv } from "vite";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig(({ command, mode, isPreview }) => {
  const api = loadEnv(mode, process.cwd()).VITE_API; // the server's address; unset = the same as the app's
  // the published page runs its own code and talks to its own server, nothing else
  const csp = `default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; img-src 'self' blob: data:; media-src 'self' blob:; ` +
    `manifest-src 'self'; worker-src 'self'; connect-src 'self' ${api ? new URL(api).origin : ""}; base-uri 'none'; form-action 'none'`;
  return {
    base: command === "build" || isPreview ? "/uns/" : "/", // GitHub Pages serves it at /<repo>/, next to Spanish Buddy
    server: { port: 5180, strictPort: true, proxy: { "/api": "http://127.0.0.1:8790" } },
    preview: { port: 5180, strictPort: true, proxy: { "/api": "http://127.0.0.1:8790" } },
    plugins: [
      react(),
      command === "build" && { name: "csp", transformIndexHtml: () => [{ tag: "meta", attrs: { "http-equiv": "Content-Security-Policy", content: csp }, injectTo: "head-prepend" }] },
      VitePWA({
        strategies: "injectManifest",
        srcDir: "src",
        filename: "sw.js",
        registerType: "autoUpdate",
        injectManifest: { globPatterns: ["**/*.{js,css,html,woff2,png,json}"], maximumFileSizeToCacheInBytes: 12_000_000 }, // the dictionary too
        manifest: {
          name: "Uns",
          short_name: "Uns",
          display: "standalone",
          orientation: "portrait",
          background_color: "#1c1017",
          theme_color: "#25151e",
          icons: [
            { src: "icon-192.png", sizes: "192x192", type: "image/png" },
            { src: "icon-512.png", sizes: "512x512", type: "image/png" },
            { src: "icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
          ],
        },
      }),
    ],
  };
});
