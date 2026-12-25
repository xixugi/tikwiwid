import tailwindcss from "@tailwindcss/vite"
import react from "@vitejs/plugin-react"
import { defineConfig } from "vite"

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    strictPort: true,
    proxy: {
      "/ws": {
        target: process.env.TIKWIWID_BACKEND || "http://127.0.0.1:3000",
        ws: true,
      },
    },
  },
  base: "/overlay/",
})
