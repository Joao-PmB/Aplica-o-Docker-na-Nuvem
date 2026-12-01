import { createHash, randomInt, timingSafeEqual } from "node:crypto";
import { existsSync } from "node:fs";
import express, { type NextFunction, type Request, type Response } from "express";
import { abrirBanco } from "./banco.js";
import { Cache } from "./cache.js";
import { Metricas } from "./metricas.js";

export interface Config {
  adminToken: string;
  caminhoBanco: string;
  pastaCliente?: string;
  limitePorMinuto?: number;
}

const MAX_LINKS = 1000;
const MAX_CACHE = 500;
const MAX_PAINEIS = 50;
// Sem vogais nem caracteres parecidos (0/O, 1/l), para não formar palavras.
const ALFABETO = "bcdfghjkmnpqrstvwxyzBCDFGHJKLMNPQRSTVWXYZ23456789";
const FORMATO_CODIGO = /^[A-Za-z0-9]{6}$/;

function gerarCodigo() {
  let codigo = "";
  for (let i = 0; i < 6; i++) codigo += ALFABETO[randomInt(ALFABETO.length)];
  return codigo;
}

// Aceita apenas http/https e recusa links para o próprio encurtador (laço infinito).
function validarUrl(texto: unknown, hostDoSite: string | undefined): string | null {
  if (typeof texto !== "string" || texto.length > 2048) return null;
  let url: URL;
  try {
    url = new URL(texto.trim());
  } catch {
    return null;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return null;
  if (url.username || url.password) return null;
  if (url.host === hostDoSite) return null;
  return url.href;
}

export function criarApp(config: Config) {
  const banco = abrirBanco(config.caminhoBanco);
  const cache = new Cache(MAX_CACHE);
  const metricas = new Metricas();
  const pendentes = new Map<string, number>(); // cliques ainda não gravados
  const paineis = new Set<Response>(); // navegadores com o painel aberto

  const resumoSenha = createHash("sha256").update(config.adminToken).digest();
  const senhaCorreta = (valor: string | undefined) =>
    valor !== undefined &&
    timingSafeEqual(createHash("sha256").update(valor).digest(), resumoSenha);

  const app = express();
  app.disable("x-powered-by");

  app.get("/health", (_req, res) => {
    res.json({ status: "ok" });
  });

  // Redirecionamento: é a rota que mais trabalha.
  app.get("/:codigo", (req, res, next) => {
    const inicio = performance.now();
    const codigo = req.params.codigo;
    if (!FORMATO_CODIGO.test(codigo)) return next();

    // "x-cache: off" só vale com a senha. No teste, a senha vai nos dois modos,
    // para os dois terem o mesmo custo de verificação.
    const pedido = req.get("x-cache");
    const desligar = pedido !== undefined && senhaCorreta(req.get("x-admin-token")) && pedido === "off";

    let url: string | undefined;
    if (desligar) {
      url = banco.buscarUrl(codigo);
    } else {
      url = cache.buscar(codigo);
      if (url !== undefined) {
        metricas.acertos++;
      } else {
        url = banco.buscarUrl(codigo);
        if (url !== undefined) {
          metricas.falhas++;
          cache.guardar(codigo, url);
        }
      }
    }

    if (url === undefined) {
      res.status(404).type("text/plain").send("Link não encontrado.");
      return;
    }
    if (desligar) metricas.semCache++;
    if (req.method === "GET") pendentes.set(codigo, (pendentes.get(codigo) ?? 0) + 1);

    // 302 e no-store: o navegador sempre volta aqui, então todo clique é contado.
    res.set("Cache-Control", "no-store");
    res.redirect(302, url);
    metricas.registrar(performance.now() - inicio);
  });

  // Limite de chamadas por minuto, por endereço. Vem antes da senha para dificultar adivinhação.
  const limite = config.limitePorMinuto ?? 120;
  const chamadas = new Map<string, number>();
  const zerarLimite = setInterval(() => chamadas.clear(), 60_000);
  const limitar = (req: Request, res: Response, next: NextFunction) => {
    const ip = req.ip ?? "desconhecido";
    const total = (chamadas.get(ip) ?? 0) + 1;
    chamadas.set(ip, total);
    if (total > limite) {
      res.status(429).json({ erro: "Muitas tentativas. Aguarde um minuto." });
      return;
    }
    next();
  };
  const exigirSenha = (req: Request, res: Response, next: NextFunction) => {
    if (!senhaCorreta(req.get("x-admin-token"))) {
      res.status(401).json({ erro: "Senha incorreta." });
      return;
    }
    next();
  };

  app.use("/api/links", limitar, exigirSenha, express.json({ limit: "10kb" }));

  app.get("/api/links", (_req, res) => {
    const links = banco.listar().map((link) => ({
      ...link,
      cliques: link.cliques + (pendentes.get(link.codigo) ?? 0),
    }));
    res.json(links);
  });

  app.post("/api/links", (req, res) => {
    const url = validarUrl(req.body?.url, req.get("host"));
    if (!url) {
      res.status(400).json({ erro: "Endereço inválido. Use um link que comece com http:// ou https://." });
      return;
    }
    if (banco.contar() >= MAX_LINKS) {
      res.status(409).json({ erro: "Limite de links atingido. Apague algum." });
      return;
    }
    let codigo = gerarCodigo();
    while (banco.buscarUrl(codigo) !== undefined) codigo = gerarCodigo();
    banco.inserir(codigo, url);
    res.status(201).json({ codigo, url });
  });

  app.delete("/api/links/:codigo", (req, res) => {
    const { codigo } = req.params;
    cache.remover(codigo);
    pendentes.delete(codigo);
    if (banco.apagar(codigo)) res.status(204).end();
    else res.status(404).json({ erro: "Link não encontrado." });
  });

  // Painel em tempo real (SSE): a conexão fica aberta e o servidor envia os números.
  app.get("/api/metricas", (_req, res) => {
    if (paineis.size >= MAX_PAINEIS) {
      res.status(503).json({ erro: "Muitos painéis abertos." });
      return;
    }
    res.set({ "Content-Type": "text/event-stream", "Cache-Control": "no-cache" });
    res.flushHeaders();
    res.write(`data: ${JSON.stringify(metricas.resumo(cache.tamanho))}\n\n`);
    paineis.add(res);
    res.on("close", () => paineis.delete(res));
  });

  app.use("/api", (_req, res) => {
    res.status(404).json({ erro: "Rota não encontrada." });
  });

  if (config.pastaCliente && existsSync(config.pastaCliente)) {
    app.use(express.static(config.pastaCliente));
  }

  app.use((_req, res) => {
    res.status(404).type("text/plain").send("Página não encontrada.");
  });

  app.use((erro: Error & { status?: number }, _req: Request, res: Response, _next: NextFunction) => {
    const status = erro.status ?? 500;
    if (status >= 500) console.error(erro);
    res.status(status).json({ erro: status < 500 ? "Pedido inválido." : "Erro interno." });
  });

  const gravarCliques = () => {
    if (pendentes.size === 0) return;
    banco.somarCliques(pendentes);
    pendentes.clear();
  };
  const gravacao = setInterval(() => {
    try {
      gravarCliques();
    } catch (erro) {
      console.error("Falha ao gravar cliques, tentarei de novo:", erro);
    }
  }, 2000);

  const medicao = setInterval(() => {
    metricas.fecharSegundo();
    if (paineis.size === 0) return;
    const mensagem = `data: ${JSON.stringify(metricas.resumo(cache.tamanho))}\n\n`;
    for (const painel of paineis) painel.write(mensagem);
  }, 1000);

  const encerrar = () => {
    for (const temporizador of [zerarLimite, gravacao, medicao]) clearInterval(temporizador);
    for (const painel of paineis) painel.end();
    metricas.parar();
    gravarCliques();
    banco.fechar();
  };

  return { app, encerrar };
}
