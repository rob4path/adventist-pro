import { defineConfig } from "vite";
import tailwind from "@tailwindcss/vite";
export default defineConfig({
  root: "admin",
  base: "/admin/",
  plugins: [tailwind()],
  esbuild: { jsx: "automatic" },
  build: { outDir: "../dist/admin", emptyOutDir: true },
});
