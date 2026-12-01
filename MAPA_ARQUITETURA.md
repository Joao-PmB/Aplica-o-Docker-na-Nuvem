# Mapa de Arquitetura: encurtador de links (G5)

> Rascunho: provedor, máquina e custo serão trocados pelos da nuvem que o grupo escolher.

```mermaid
flowchart LR
  U[Navegador] -- "HTTP: API e links curtos" --> E
  E -- "SSE: métricas a cada 1 s" --> U
  subgraph N["Nuvem: Azure Container Instances, 1 vCPU, 1 GB"]
    subgraph C["Container Docker (node:22-alpine)"]
      E["Express (Node 22)<br>API + arquivos do React"]
      M["Cache na RAM<br>até 500 links"]
      D["SQLite<br>/data/encurtador.db"]
      E -- "1º: procura" --> M
      E -- "2º: se não achou" --> D
      E -- "cliques em lote, a cada 2 s" --> D
    end
  end
  G["GitHub Actions"] -- "publica a imagem" --> R["ghcr.io"]
  R -- "imagem" --> C
```

| Escolha | Justificativa |
|---|---|
| **Provedor: Azure Container Instances** | Citado no enunciado, roda o container sem administrar VM e cobra por segundo. O Azure for Students não exige cartão. Custo estimado por mês ligado direto (730 h, 1 vCPU, 1 GB, sem impostos): **US$ 32,81** em East US ou **US$ 65,62** em Brazil South (API de preços da Azure, 30/11/2026). Reserva: Render, gratuito |
| **Máquina: 1 vCPU, 1 GB, x86** | Em uso normal o app é limitado por **E/S**: CPU em 0,3%. Sob estresse passa a ser limitado por **CPU**: um núcleo em 100%, com cerca de 40 MB no container. O Node usa uma thread principal para atender, por isso mais núcleos ajudam pouco (num teste único: 5,7 mil/s com 1 CPU e 7,5 mil/s sem limite, em 12 threads). ARM (RISC) seria possível, pois o código não depende da arquitetura, mas o ACI que usamos é x86 |
| **Linguagem: TypeScript (Node 22 e React)** | Uma linguagem para tudo. O event loop atende muitas conexões sem uma thread para cada |
| **Banco: SQLite** | Dentro do próprio container, sem outro serviço. Limite: no ACI os dados somem se o container for recriado |
| **Cache: RAM** | Evita a consulta ao banco nos links mais acessados |
| **Container: 1 imagem, 2 etapas** | A segunda etapa leva só o necessário: **249 MB** em disco, **~63 MB** compactada. Quase tudo é o Node (163 MB); nosso código e bibliotecas somam ~8 MB. Roda sem root |
| **Docker em vez de direto na VM** | Mesma imagem no Linux, Windows (Docker Desktop) e nuvem, com as mesmas versões |
| **100 usuários simultâneos** | Medido com 1 CPU no computador do grupo: 5,9 mil acessos/s, sem erros. Para crescer: várias réplicas com balanceador, e Redis/PostgreSQL no lugar do cache local e do SQLite |
