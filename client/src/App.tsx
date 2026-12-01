import { useState } from "react";
import { Links } from "./Links";
import { Painel } from "./Painel";

export function App() {
  const [tela, setTela] = useState<"links" | "painel">("links");
  return (
    <main>
      <h1>Encurtador de links</h1>
      <nav>
        <button aria-current={tela === "links"} onClick={() => setTela("links")}>Links</button>
        <button aria-current={tela === "painel"} onClick={() => setTela("painel")}>Painel</button>
      </nav>
      {tela === "links" ? <Links /> : <Painel />}
    </main>
  );
}
