import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import cesium from "vite-plugin-cesium";
import dts from "vite-plugin-dts";
import { resolve } from "path";

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), cesium(), dts({ include: ["src"] })],
  resolve: {
    alias: {
      // Direct mapping for Cesium's internal zip imports
      "@zip.js/zip.js/lib": resolve(
        __dirname,
        "node_modules/@zip.js/zip.js/lib"
      ),
      // Standard entry point
      "@zip.js/zip.js": resolve(
        __dirname,
        "node_modules/@zip.js/zip.js/index.js"
      ),
    },
  },
  build: {
    lib: {
      entry: resolve(__dirname, "src/index.ts"),
      name: "CesiumMeasureTS",
      fileName: "index",
    },
    rollupOptions: {
      external: ["react", "cesium", "resium"],
      output: {
        globals: {
          react: "React",
          cesium: "Cesium",
          resium: "Resium",
        },
      },
    },
  },
  optimizeDeps: {
    include: [
      "cesium",
      "resium",
      "@zip.js/zip.js",
      "mersenne-twister", // Force Vite to pre-bundle this CJS dependency
    ],
    esbuildOptions: {
      // Some dependencies might need to be treated as global
      define: {
        global: "globalThis",
      },
    },
  },
});
