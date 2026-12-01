import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react()],
  // Durante o desenvolvimento, o Vite repassa a API ao servidor.
  server: { proxy: { "/api": "http://localhost:3000" } },
  // A biblioteca de gráficos passa do aviso padrão de 500 kB.
  build: { outDir: "../dist/client", emptyOutDir: true, chunkSizeWarningLimit: 800 },
});
