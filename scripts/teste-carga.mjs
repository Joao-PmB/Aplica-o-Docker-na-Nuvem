// Teste de carga do SURPREENDA: compara o encurtador com e sem cache.
// Uso: node scripts/teste-carga.mjs ENDERECO SENHA [segundos] [rodadas] [conexoes]
// Ex.: node scripts/teste-carga.mjs http://localhost:3000 minhasenha 10 3 10,100,500
import { mkdirSync, writeFileSync } from "node:fs";
import autocannon from "autocannon";

const [endereco, senha, segundos = "10", rodadas = "3", conexoes = "10,100,500"] = process.argv.slice(2);
if (!endereco || !senha) {
  console.error("Uso: node scripts/teste-carga.mjs ENDERECO SENHA [segundos] [rodadas] [conexoes]");
  process.exit(1);
}
const base = endereco.replace(/\/+$/, "");
const cabecalhos = { "Content-Type": "application/json", "x-admin-token": senha };

const criacao = await fetch(`${base}/api/links`, {
  method: "POST", headers: cabecalhos, body: JSON.stringify({ url: "https://example.com/" }),
});
if (!criacao.ok) {
  console.error(`Não consegui criar o link de teste (${criacao.status}): ${await criacao.text()}`);
  process.exit(1);
}
const { codigo } = await criacao.json();

// A senha vai nos dois modos, para a comparação ser justa.
const medir = (modo, qtd, duracao) =>
  autocannon({
    url: `${base}/${codigo}`, connections: qtd, duration: duracao,
    headers: { "x-admin-token": senha, "x-cache": modo },
  });
const mediana = (lista) => {
  const ordem = [...lista].sort((a, b) => a - b);
  const meio = Math.floor(ordem.length / 2);
  return ordem.length % 2 ? ordem[meio] : (ordem[meio - 1] + ordem[meio]) / 2;
};

// Pausa entre medições, para uma não atrapalhar a seguinte.
const pausa = () => new Promise((ok) => setTimeout(ok, 3000));

const tabela = [];
try {
  console.log("Aquecendo...");
  await medir("off", 10, 3);
  await medir("on", 10, 3);
  await pausa();
  for (const qtd of conexoes.split(",").map(Number)) {
    const medidas = { off: [], on: [] };
    for (let r = 0; r < Number(rodadas); r++) {
      // Alterna a ordem, para nenhum modo ser sempre o primeiro.
      for (const modo of r % 2 ? ["on", "off"] : ["off", "on"]) {
        console.log(`${qtd} conexões, rodada ${r + 1}, cache ${modo === "on" ? "ligado" : "desligado"}`);
        medidas[modo].push(await medir(modo, qtd, Number(segundos)));
        await pausa();
      }
    }
    for (const modo of ["off", "on"]) {
      const m = medidas[modo];
      tabela.push({
        conexoes: qtd,
        cache: modo === "on" ? "ligado" : "desligado",
        "acessos/s": Math.round(mediana(m.map((x) => x.requests.average))),
        "latência mediana (ms)": mediana(m.map((x) => x.latency.p50)),
        "latência p99 (ms)": mediana(m.map((x) => x.latency.p99)),
        "respostas 302": m.reduce((s, x) => s + x["3xx"], 0),
        "outras respostas": m.reduce((s, x) => s + x["1xx"] + x["2xx"] + x["4xx"] + x["5xx"], 0),
        "erros/timeouts": m.reduce((s, x) => s + x.errors + x.timeouts, 0),
      });
    }
  }
} finally {
  await fetch(`${base}/api/links/${codigo}`, { method: "DELETE", headers: cabecalhos }).catch(() => {});
}

console.table(tabela);
for (let i = 0; i < tabela.length; i += 2) {
  const ganho = (tabela[i + 1]["acessos/s"] / tabela[i]["acessos/s"] - 1) * 100;
  console.log(`${tabela[i].conexoes} conexões: cache ligado fez ${ganho.toFixed(1)}% ${ganho >= 0 ? "a mais" : "(a menos)"} de acessos/s`);
}
mkdirSync("resultados", { recursive: true });
const arquivo = `resultados/carga-${new Date().toISOString().replace(/[:.]/g, "-")}.json`;
writeFileSync(arquivo, JSON.stringify({ endereco: base, segundos, rodadas, tabela }, null, 2));
console.log(`Salvo em ${arquivo}`);
