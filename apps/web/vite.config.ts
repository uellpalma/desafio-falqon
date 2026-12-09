import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv } from "vite";

const envDir = fileURLToPath(new URL("../..", import.meta.url));

export default defineConfig(({ mode }) => {
  // carrega o .env da raiz do monorepo (todas as chaves, não só VITE_*)
  const env = { ...loadEnv(mode, envDir, ""), ...process.env };
  const webPort = Number(env.WEB_PORT ?? 5173);
  const apiUrl = env.API_PROXY_TARGET ?? `http://localhost:${env.PORT ?? 3333}`;

  return {
    plugins: [react(), tailwindcss()],
    envDir,
    resolve: {
      alias: {
        "@": fileURLToPath(new URL("./src", import.meta.url)),
      },
    },
    server: {
      port: webPort,
      strictPort: true,
      proxy: {
        "/api": {
          target: apiUrl,
          changeOrigin: true,
          rewrite: (path) => path.replace(/^\/api/, ""),
        },
      },
    },
  };
});
