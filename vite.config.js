import { defineConfig } from "vite";
import { viteSingleFile } from "vite-plugin-singlefile";

// Kaynak: src/. `npm run build` tek dosyalık sürümü üretip iki yere kopyalar:
//   index.html              → GitHub Pages bunu yayınlar
//   PAU-Racing-Studyo.html  → çift tıkla açılır
export default defineConfig({
  root: "src",
  base: "./",
  plugins: [viteSingleFile()],
  build: { outDir: "../dist", emptyOutDir: true, assetsInlineLimit: 100000000 },
});
