import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      "/clients": "http://localhost:3000",
      "/stats": "http://localhost:3000",
      "/test": "http://localhost:3000",
    },
  },
});
