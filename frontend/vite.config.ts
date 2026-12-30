import path from "path";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          "react-vendor": ["react", "react-dom", "react-router-dom"],
          "data-vendor": ["@tanstack/react-query", "zustand", "@supabase/supabase-js"],
          "motion-vendor": ["framer-motion"],
          "charts-vendor": ["recharts"],
          "editor-vendor": [
            "codemirror",
            "@codemirror/state",
            "@codemirror/view",
            "@codemirror/language",
            "@codemirror/theme-one-dark",
          ],
          "editor-langs": [
            "@codemirror/lang-cpp",
            "@codemirror/lang-css",
            "@codemirror/lang-html",
            "@codemirror/lang-java",
            "@codemirror/lang-javascript",
            "@codemirror/lang-json",
            "@codemirror/lang-markdown",
            "@codemirror/lang-python",
            "@codemirror/lang-sql",
          ],
        },
      },
    },
  },
  server: {
    port: 5173,
    host: true,
  },
});
