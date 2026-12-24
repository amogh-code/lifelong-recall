import { defineConfig } from "vite";
export default defineConfig({ base: "/lifelong-recall/", build: { target: "es2022", assetsInlineLimit: 0, rollupOptions: { input: ["index.html", "play.html", "product.html", "about.html", "made.html", "how.html"] } } });
