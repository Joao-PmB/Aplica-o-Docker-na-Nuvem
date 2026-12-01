import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { criarApp } from "../dist/server/app.js";

const SENHA = "senha-de-teste";
const cab = { "Content-Type": "application/json", "x-admin-token": SENHA };
const pasta = mkdtempSync(join(tmpdir(), "encurtador-"));
const caminhoBanco = join(pasta, "teste.db");
let instancia, servidor, base;

async function ligar(extra = {}) {
  instancia = criarApp({ adminToken: SENHA, caminhoBanco, limitePorMinuto: 1000, ...extra });
  await new Promise((ok) => (servidor = instancia.app.listen(0, "127.0.0.1", ok)));
  base = `http://127.0.0.1:${servidor.address().port}`;
}
async function desligar() {
  servidor.closeAllConnections();
  await new Promise((ok) => servidor.close(ok));
  instancia.encerrar();
}
before(() => ligar());
after(async () => {
  await desligar();
  rmSync(pasta, { recursive: true, force: true });
});

const criar = (url) => fetch(`${base}/api/links`, { method: "POST", headers: cab, body: JSON.stringify({ url }) });
const novo = async (url = "https://example.com/pagina") => (await (await criar(url)).json()).codigo;
const abrir = (codigo, headers = {}) => fetch(`${base}/${codigo}`, { redirect: "manual", headers });
const listar = async () => (await fetch(`${base}/api/links`, { headers: cab })).json();
async function metricas() {
  const leitor = (await fetch(`${base}/api/metricas`)).body.getReader();
  const texto = new TextDecoder().decode((await leitor.read()).value);
  await leitor.cancel();
  return JSON.parse(texto.replace("data: ", ""));
}

test("health responde ok", async () => {
  assert.deepEqual(await (await fetch(`${base}/health`)).json(), { status: "ok" });
});

test("cria e redireciona com 302", async () => {
  const resposta = await abrir(await novo());
  assert.equal(resposta.status, 302);
  assert.equal(resposta.headers.get("location"), "https://example.com/pagina");
  assert.equal(resposta.headers.get("cache-control"), "no-store");
});

test("recusa sem senha ou com senha errada", async () => {
  assert.equal((await fetch(`${base}/api/links`)).status, 401);
  assert.equal((await fetch(`${base}/api/links`, { headers: { "x-admin-token": "errada" } })).status, 401);
  assert.equal((await fetch(`${base}/api/links/abc123`, { method: "DELETE" })).status, 401);
});

test("recusa endereços inválidos", async () => {
  for (const url of ["", "texto", "javascript:alert(1)", "ftp://a.com", "https://u:s@a.com", `${base}/abc123`, 5, null, "https://a.com/" + "x".repeat(2100)]) {
    assert.equal((await criar(url)).status, 400, String(url));
  }
});

test("JSON quebrado devolve 400", async () => {
  assert.equal((await fetch(`${base}/api/links`, { method: "POST", headers: cab, body: "{" })).status, 400);
});

test("código inexistente devolve 404", async () => {
  assert.equal((await abrir("zzzzzz")).status, 404);
});

test("conta cliques (HEAD não conta)", async () => {
  const codigo = await novo();
  for (let i = 0; i < 3; i++) await abrir(codigo);
  await fetch(`${base}/${codigo}`, { method: "HEAD", redirect: "manual" });
  assert.equal((await listar()).find((l) => l.codigo === codigo).cliques, 3);
});

test("cache: primeira busca no banco, segunda na memória", async () => {
  const codigo = await novo();
  const antes = await metricas();
  await abrir(codigo);
  await abrir(codigo);
  const depois = await metricas();
  assert.equal(depois.falhas - antes.falhas, 1);
  assert.equal(depois.acertos - antes.acertos, 1);
});

test("cache só desliga com a senha", async () => {
  const codigo = await novo();
  await abrir(codigo);
  const antes = await metricas();
  await abrir(codigo, { "x-cache": "off", "x-admin-token": SENHA });
  await abrir(codigo, { "x-cache": "off", "x-admin-token": "errada" });
  const depois = await metricas();
  assert.equal(depois.semCache - antes.semCache, 1);
  assert.equal(depois.acertos - antes.acertos, 1);
});

test("link apagado para de funcionar mesmo estando no cache", async () => {
  const codigo = await novo();
  await abrir(codigo);
  assert.equal((await fetch(`${base}/api/links/${codigo}`, { method: "DELETE", headers: cab })).status, 204);
  assert.equal((await abrir(codigo)).status, 404);
  assert.equal((await fetch(`${base}/api/links/${codigo}`, { method: "DELETE", headers: cab })).status, 404);
});

test("links e cliques continuam após reiniciar", async () => {
  const codigo = await novo();
  await abrir(codigo);
  await desligar();
  await ligar();
  assert.equal((await listar()).find((l) => l.codigo === codigo).cliques, 1);
  assert.equal((await abrir(codigo)).status, 302);
});

test("limita o número de chamadas por minuto", async () => {
  await desligar();
  await ligar({ limitePorMinuto: 3 });
  const status = [];
  for (let i = 0; i < 4; i++) status.push((await fetch(`${base}/api/links`, { headers: cab })).status);
  assert.deepEqual(status, [200, 200, 200, 429]);
});
