import { createServer } from "node:http";
import { fileURLToPath } from "node:url";
import { criarApp } from "./app.js";

const adminToken = process.env.ADMIN_TOKEN;
if (!adminToken) {
  console.error("Defina a variável ADMIN_TOKEN (senha de administrador).");
  process.exit(1);
}

const porta = Number(process.env.PORT ?? 3000);
const { app, encerrar } = criarApp({
  adminToken,
  caminhoBanco: process.env.DB_PATH ?? "./data/encurtador.db",
  pastaCliente: fileURLToPath(new URL("../client", import.meta.url)),
});

// backlog = fila de conexões esperando o servidor aceitar. O padrão (511)
// transbordou no nosso teste com 500 conexões simultâneas.
const servidor = createServer(app);
servidor.on("error", (erro) => {
  console.error(erro.message);
  process.exit(1);
});
servidor.listen({ port: porta, backlog: 4096 }, () => {
  console.log(`Encurtador rodando na porta ${porta}`);
});

// O "docker stop" envia SIGTERM: grava os cliques pendentes antes de sair.
function sair() {
  servidor.close();
  servidor.closeAllConnections();
  encerrar();
  process.exit(0);
}
process.on("SIGTERM", sair);
process.on("SIGINT", sair);
