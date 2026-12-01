// Banco SQLite. O módulo node:sqlite já vem no Node, sem biblioteca para compilar.
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { DatabaseSync } from "node:sqlite";

export interface Link {
  codigo: string;
  url: string;
  cliques: number;
  criado_em: string;
}

export function abrirBanco(caminho: string) {
  if (caminho !== ":memory:") mkdirSync(dirname(caminho), { recursive: true });
  const db = new DatabaseSync(caminho);
  db.exec(`
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS links (
      codigo    TEXT PRIMARY KEY,
      url       TEXT NOT NULL,
      cliques   INTEGER NOT NULL DEFAULT 0,
      criado_em TEXT NOT NULL
    );
  `);

  // Consultas preparadas uma única vez e reaproveitadas.
  const inserir = db.prepare("INSERT INTO links (codigo, url, criado_em) VALUES (?, ?, ?)");
  const buscar = db.prepare("SELECT url FROM links WHERE codigo = ?");
  const listar = db.prepare("SELECT codigo, url, cliques, criado_em FROM links ORDER BY criado_em DESC");
  const apagar = db.prepare("DELETE FROM links WHERE codigo = ?");
  const contar = db.prepare("SELECT COUNT(*) AS total FROM links");
  const somar = db.prepare("UPDATE links SET cliques = cliques + ? WHERE codigo = ?");

  return {
    inserir: (codigo: string, url: string) => {
      inserir.run(codigo, url, new Date().toISOString());
    },
    buscarUrl: (codigo: string) => (buscar.get(codigo) as { url: string } | undefined)?.url,
    listar: () => listar.all() as unknown as Link[],
    apagar: (codigo: string) => Number(apagar.run(codigo).changes) > 0,
    contar: () => (contar.get() as { total: number }).total,
    // Grava vários cliques em uma só transação.
    somarCliques: (pendentes: Map<string, number>) => {
      db.exec("BEGIN");
      try {
        for (const [codigo, quantidade] of pendentes) somar.run(quantidade, codigo);
        db.exec("COMMIT");
      } catch (erro) {
        db.exec("ROLLBACK");
        throw erro;
      }
    },
    fechar: () => db.close(),
  };
}

export type Banco = ReturnType<typeof abrirBanco>;
