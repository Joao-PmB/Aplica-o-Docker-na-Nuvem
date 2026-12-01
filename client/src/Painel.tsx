import { useEffect, useState } from "react";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

interface Amostra {
  hora: number;
  reqPorSegundo: number;
  latenciaMediaMs: number;
  cpuPorcento: number;
  memoriaMb: number;
  atrasoEventLoopMs: number;
}

interface Resumo {
  redirecionamentos: number;
  acertos: number;
  falhas: number;
  semCache: number;
  itensNoCache: number;
  arquitetura: string;
  nucleos: number;
  node: string;
  ligadoHaSegundos: number;
  historico: Amostra[];
}

const hora = (valor: number) => new Date(valor).toLocaleTimeString("pt-BR");
const numero = (valor: number, casas = 0) =>
  valor.toLocaleString("pt-BR", { minimumFractionDigits: casas, maximumFractionDigits: casas });

// Arredonda o topo do gráfico para um número fácil de ler (10, 20, 50, 100...).
function topo(maximo: number) {
  const base = 10 ** Math.floor(Math.log10(Math.max(10, maximo)));
  return [1, 2, 4, 5, 8, 10].map((n) => n * base).find((n) => n >= maximo) ?? maximo;
}

function tempoLigado(segundos: number) {
  const h = Math.floor(segundos / 3600);
  const m = Math.floor((segundos % 3600) / 60);
  return h ? `${h} h ${m} min` : `${m} min ${segundos % 60} s`;
}

function Grafico({ titulo, campo, dados, unidade }: {
  titulo: string; campo: "reqPorSegundo" | "cpuPorcento"; dados: Amostra[]; unidade: string;
}) {
  return (
    <figure>
      <figcaption>{titulo}</figcaption>
      <ResponsiveContainer width="100%" height={180}>
        <LineChart data={dados} margin={{ top: 8, right: 12, bottom: 0, left: 0 }}>
          <CartesianGrid vertical={false} stroke="#e3e3e3" />
          <XAxis dataKey="hora" tickFormatter={hora} minTickGap={60} stroke="#666" fontSize={12} />
          <YAxis allowDecimals={false} width={56} stroke="#666" fontSize={12}
            domain={[0, topo]} />
          <Tooltip labelFormatter={(valor) => hora(Number(valor))}
            formatter={(valor) => [`${numero(Number(valor))} ${unidade}`, titulo]}
            itemStyle={{ color: "#222" }} />
          <Line dataKey={campo} stroke="#1f5fa8" strokeWidth={2} dot={false} isAnimationActive={false} />
        </LineChart>
      </ResponsiveContainer>
    </figure>
  );
}

export function Painel() {
  const [resumo, setResumo] = useState<Resumo | null>(null);
  const [conectado, setConectado] = useState(true);

  useEffect(() => {
    const fonte = new EventSource("/api/metricas");
    fonte.onmessage = (evento) => {
      setResumo(JSON.parse(evento.data));
      setConectado(true);
    };
    fonte.onerror = () => setConectado(false);
    return () => fonte.close();
  }, []);

  if (!resumo) return <p>{conectado ? "Carregando..." : "Sem conexão com o servidor."}</p>;

  const ultima = resumo.historico.at(-1);
  const consultas = resumo.acertos + resumo.falhas;
  const linhas: [string, string][] = [
    ["Acessos aos links", numero(resumo.redirecionamentos)],
    ["Tempo médio por acesso, dentro do servidor", ultima?.reqPorSegundo ? `${numero(ultima.latenciaMediaMs, 3)} ms` : "sem acessos agora"],
    ["Encontrados no cache (memória)", consultas ? `${numero(resumo.acertos)} (${numero((resumo.acertos / consultas) * 100, 1)}%)` : "0"],
    ["Buscados no banco", numero(resumo.falhas)],
    ["Com cache desligado no teste", numero(resumo.semCache)],
    ["Links guardados no cache", numero(resumo.itensNoCache)],
    ["Memória usada", ultima ? `${numero(ultima.memoriaMb)} MB` : "-"],
    ["Maior atraso do event loop", ultima ? `${numero(ultima.atrasoEventLoopMs, 1)} ms` : "-"],
    ["Máquina", `${resumo.arquitetura}, ${resumo.nucleos} núcleo(s), Node ${resumo.node}`],
    ["Ligado há", tempoLigado(resumo.ligadoHaSegundos)],
  ];

  return (
    <section>
      {!conectado && <p role="alert" className="aviso">Sem conexão. Tentando de novo...</p>}
      <Grafico titulo="Acessos por segundo" campo="reqPorSegundo" dados={resumo.historico} unidade="acessos/s" />
      <Grafico titulo="Uso de CPU (100% = um núcleo)" campo="cpuPorcento" dados={resumo.historico} unidade="%" />
      <h2>Números</h2>
      <table>
        <tbody>
          {linhas.map(([nome, valor]) => (
            <tr key={nome}><th scope="row">{nome}</th><td className="numero">{valor}</td></tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
