import { useCallback, useEffect, useState, type FormEvent } from "react";

interface Link {
  codigo: string;
  url: string;
  cliques: number;
}

const CHAVE = "senha";

export function Links() {
  const [senha, setSenha] = useState(sessionStorage.getItem(CHAVE) ?? "");
  const [campoSenha, setCampoSenha] = useState("");
  const [url, setUrl] = useState("");
  const [links, setLinks] = useState<Link[]>([]);
  const [aviso, setAviso] = useState("");
  const [copiado, setCopiado] = useState("");

  const sair = useCallback(() => {
    sessionStorage.removeItem(CHAVE);
    setSenha("");
    setLinks([]);
  }, []);

  // Faz a chamada à API e devolve null se algo deu errado.
  const chamar = useCallback(
    async (caminho: string, opcoes: RequestInit = {}) => {
      try {
        const resposta = await fetch(caminho, {
          ...opcoes,
          headers: { "Content-Type": "application/json", "x-admin-token": senha },
        });
        if (!resposta.ok) {
          const corpo = await resposta.json().catch(() => ({}));
          setAviso(corpo.erro ?? "Algo deu errado.");
          if (resposta.status === 401) sair();
          return null;
        }
        return resposta;
      } catch {
        setAviso("Sem conexão com o servidor.");
        return null;
      }
    },
    [senha, sair],
  );

  const carregar = useCallback(async () => {
    const resposta = await chamar("/api/links");
    if (resposta) setLinks(await resposta.json());
  }, [chamar]);

  useEffect(() => {
    if (!senha) return;
    carregar();
    // Atualiza a contagem de cliques sozinho.
    const intervalo = setInterval(carregar, 5000);
    return () => clearInterval(intervalo);
  }, [senha, carregar]);

  function entrar(evento: FormEvent) {
    evento.preventDefault();
    setAviso("");
    sessionStorage.setItem(CHAVE, campoSenha);
    setSenha(campoSenha);
    setCampoSenha("");
  }

  async function encurtar(evento: FormEvent) {
    evento.preventDefault();
    setAviso("");
    const resposta = await chamar("/api/links", { method: "POST", body: JSON.stringify({ url }) });
    if (!resposta) return;
    setUrl("");
    carregar();
  }

  async function apagar(link: Link) {
    if (!confirm(`Apagar o link /${link.codigo}?`)) return;
    setAviso("");
    if (await chamar(`/api/links/${link.codigo}`, { method: "DELETE" })) carregar();
  }

  async function copiar(codigo: string) {
    const texto = `${location.origin}/${codigo}`;
    try {
      await navigator.clipboard.writeText(texto);
      setCopiado(codigo);
      setTimeout(() => setCopiado(""), 2000);
    } catch {
      // Sem HTTPS o navegador bloqueia a cópia automática.
      prompt("Copie o link:", texto);
    }
  }

  if (!senha) {
    return (
      <section>
        <form onSubmit={entrar}>
          <label htmlFor="senha">Senha de administrador</label>
          <div className="linha">
            <input id="senha" type="password" required value={campoSenha}
              onChange={(e) => setCampoSenha(e.target.value)} />
            <button type="submit">Entrar</button>
          </div>
        </form>
        <p role="alert" className="aviso">{aviso}</p>
      </section>
    );
  }

  return (
    <section>
      <form onSubmit={encurtar}>
        <label htmlFor="url">Cole o link que você quer encurtar</label>
        <div className="linha">
          <input id="url" type="url" required placeholder="https://..." value={url}
            onChange={(e) => setUrl(e.target.value)} />
          <button type="submit">Encurtar</button>
        </div>
      </form>
      <p role="alert" className="aviso">{aviso}</p>

      <h2>Seus links</h2>
      {links.length === 0 ? (
        <p>Nenhum link ainda.</p>
      ) : (
        <div className="rolagem">
          <table>
            <thead>
              <tr><th>Link curto</th><th>Destino</th><th className="numero">Cliques</th><th>Ações</th></tr>
            </thead>
            <tbody>
              {links.map((link) => (
                <tr key={link.codigo}>
                  <td><a href={`/${link.codigo}`} target="_blank" rel="noreferrer">/{link.codigo}</a></td>
                  <td className="destino" title={link.url}>{link.url}</td>
                  <td className="numero">{link.cliques.toLocaleString("pt-BR")}</td>
                  <td className="acoes">
                    <button onClick={() => copiar(link.codigo)}>
                      {copiado === link.codigo ? "Copiado" : "Copiar"}
                    </button>
                    <button onClick={() => apagar(link)}>Apagar</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p><button onClick={sair}>Sair</button></p>
    </section>
  );
}
