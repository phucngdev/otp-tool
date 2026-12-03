import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Khi chạy `npm run dev`, dùng luôn api/proxy.js làm middleware (giống hệt trên Vercel)
function localApi() {
  return {
    name: "local-api",
    configureServer(server) {
      server.middlewares.use("/api/proxy", async (req, res) => {
        const { default: handler } = await server.ssrLoadModule("/api/proxy.js");
        handler(req, res);
      });
    },
  };
}

export default defineConfig({ plugins: [react(), localApi()] });
