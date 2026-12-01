// Mede o que acontece dentro do servidor, um resumo por segundo.
import { arch, availableParallelism } from "node:os";
import { monitorEventLoopDelay } from "node:perf_hooks";

export interface Amostra {
  hora: number;
  reqPorSegundo: number;
  latenciaMediaMs: number;
  cpuPorcento: number; // 100 = um núcleo inteiro
  memoriaMb: number;
  atrasoEventLoopMs: number;
}

const HISTORICO = 60;

export class Metricas {
  redirecionamentos = 0;
  acertos = 0; // encontrados no cache
  falhas = 0; // precisaram do banco
  semCache = 0; // cache desligado de propósito
  historico: Amostra[] = [];

  private noSegundo = 0;
  private tempoNoSegundo = 0;
  private cpuAnterior = process.cpuUsage();
  private instanteAnterior = performance.now();
  private atraso = monitorEventLoopDelay({ resolution: 10 });

  constructor() {
    this.atraso.enable();
  }

  registrar(tempoMs: number) {
    this.redirecionamentos++;
    this.noSegundo++;
    this.tempoNoSegundo += tempoMs;
  }

  fecharSegundo() {
    const agora = performance.now();
    const decorridoMs = agora - this.instanteAnterior;
    const cpu = process.cpuUsage(this.cpuAnterior);
    this.historico.push({
      hora: Date.now(),
      reqPorSegundo: Math.round((this.noSegundo * 1000) / decorridoMs),
      latenciaMediaMs: this.noSegundo ? this.tempoNoSegundo / this.noSegundo : 0,
      cpuPorcento: Math.round((cpu.user + cpu.system) / 10 / decorridoMs),
      memoriaMb: Math.round(process.memoryUsage.rss() / 1024 / 1024),
      // Desconta os 10 ms do próprio intervalo de medição.
      atrasoEventLoopMs: Math.max(0, this.atraso.max / 1e6 - 10),
    });
    if (this.historico.length > HISTORICO) this.historico.shift();
    this.noSegundo = 0;
    this.tempoNoSegundo = 0;
    this.cpuAnterior = process.cpuUsage();
    this.instanteAnterior = agora;
    this.atraso.reset();
  }

  resumo(itensNoCache: number) {
    return {
      redirecionamentos: this.redirecionamentos,
      acertos: this.acertos,
      falhas: this.falhas,
      semCache: this.semCache,
      itensNoCache,
      arquitetura: arch(),
      nucleos: availableParallelism(),
      node: process.version,
      ligadoHaSegundos: Math.round(process.uptime()),
      historico: this.historico,
    };
  }

  parar() {
    this.atraso.disable();
  }
}
