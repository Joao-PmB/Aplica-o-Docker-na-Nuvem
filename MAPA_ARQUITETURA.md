# Mapa de Arquitetura: encurtador de links (G5)

```mermaid
flowchart LR
  U[Navegador] -- "HTTPS: API e links curtos" --> E
  E -- "SSE: métricas a cada 1 s" --> U
  subgraph N["Nuvem: Render (Oregon, EUA), plano Free: 0,1 CPU, 512 MB"]
    subgraph C["Container Docker (node:22-alpine)"]
      E["Express (Node 22)<br>API + arquivos do React"]
      M["Cache na RAM<br>até 500 links"]
      D["SQLite<br>/data/encurtador.db"]
      E -- "1º: procura" --> M
      E -- "2º: se não achou" --> D
      E -- "cliques em lote, a cada 2 s" --> D
    end
  end
  G["GitHub Actions"] -- "testa e publica a imagem" --> R["ghcr.io"]
  R -- "imagem" --> C
```

| Escolha | Justificativa (caps. 13 a 19 e Seminários Nuvem) |
|---|---|
| **Provedor: Render** | Gratuito, sem cartão, com HTTPS, executa a imagem pronta sem administrarmos VM. Custo atual: **US$ 0** por mês. Para comparar, Azure Container Instances ligado o mês todo (1 vCPU, 1 GB) custaria US$ 32,81 em East US (API de preços, 30/11/2026) |
| **Máquina: 0,1 CPU, 512 MB, x86-64** | Com pouco uso o app é limitado por **E/S** (teste local: CPU abaixo de 1%); sob estresse, por **CPU** (teste local: um núcleo em 100%). O Node atende em uma thread principal, então mais núcleos ajudam pouco uma única cópia (caps. 14, 16, 17 e 18). ARM/RISC (cap. 13) exigiria gerar a imagem para ARM; GPU (cap. 19) não ajudaria |
| **Linguagem: TypeScript (Node 22 e React)** | Uma linguagem no site e no servidor. O event loop atende muitas conexões sem uma thread para cada |
| **Banco: SQLite** | Dentro do próprio container, sem outro serviço. Limite: o plano gratuito não tem disco, e os dados somem quando o serviço dorme ou reinicia |
| **Cache: RAM** | Evita a consulta ao banco nos links mais acessados |
| **Container: 1 imagem, 2 etapas** | A etapa final leva só o necessário: 249 MB em disco, cerca de 63 MB compactada. Roda sem root |
| **Docker em vez de direto na VM** | Mesma imagem no Linux, no Windows e na nuvem, com as mesmas versões |
| **100 usuários simultâneos** | Hoje há uma cópia, e a CPU deve ser o primeiro limite. Para crescer: máquina maior ou várias réplicas com balanceador, trocando o cache local por Redis e o SQLite por PostgreSQL |
