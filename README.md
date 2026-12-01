# Encurtador de links

Trabalho de Arquitetura de Computadores II (PUC Goiás, AED N2, grupo G5).

Links longos são difíceis de ditar, projetar e digitar, e não dizem quantas pessoas acessaram. Este site cria links curtos, conta os cliques e mostra em tempo real quanto o servidor está trabalhando.

**Aplicação na nuvem:** _(Pedro: colocar o endereço aqui)_

**Mapa de Arquitetura:** [MAPA_ARQUITETURA.md](MAPA_ARQUITETURA.md)

![Tela de links](docs/links.png)
![Painel](docs/painel.png)

## Rodar no computador (Linux ou Windows)

Pré-requisitos: [Git](https://git-scm.com/downloads) e Docker. No Windows, instale o [Docker Desktop](https://www.docker.com/products/docker-desktop/) e deixe-o aberto. No Linux, instale o Docker Engine (se der erro de permissão, use `sudo` antes de `docker`).

Os comandos são iguais no terminal do Linux e no PowerShell:

```
git clone https://github.com/Joao-PmB/Aplica-o-Docker-na-Nuvem.git
cd Aplica-o-Docker-na-Nuvem
docker build -t encurtador .
docker run -d --name encurtador -p 3000:3000 -v encurtador-dados:/data -e ADMIN_TOKEN=teste123 encurtador
```

Abra http://localhost:3000 e entre com a senha `teste123`. Para parar e remover:

```
docker rm -f encurtador
```

| Variável | Para que serve | Padrão |
|---|---|---|
| `ADMIN_TOKEN` | Senha de administrador (obrigatória) | nenhum |
| `PORT` | Porta da aplicação | `3000` |
| `DB_PATH` | Arquivo do banco SQLite | `/data/encurtador.db` |

## Testes automáticos e teste de carga

Pré-requisito: [Node.js](https://nodejs.org) 22.13 ou mais novo.

```
npm ci
npm test
node scripts/teste-carga.mjs http://localhost:3000 teste123
```

O teste de carga compara o site com e sem cache e salva o resultado na pasta `resultados`. Use-o apenas contra a aplicação do grupo.

## Rodar na nuvem (Azure Container Instances)

Pré-requisito: conta [Azure for Students](https://azure.microsoft.com/free/students/). A imagem é publicada pelo GitHub em `ghcr.io/joao-pmb/encurtador:latest` a cada envio para a `main`. O pacote precisa estar público.

No [Azure Cloud Shell](https://shell.azure.com) (Bash), troque a região, o nome e a senha:

```
az provider register --namespace Microsoft.ContainerInstance --wait
az group create --name encurtador-rg --location eastus
az container create --resource-group encurtador-rg --name encurtador --image ghcr.io/joao-pmb/encurtador:latest --os-type Linux --cpu 1 --memory 1 --ports 80 --ip-address Public --dns-name-label encurtador-g5-puc --environment-variables PORT=80 --secure-environment-variables ADMIN_TOKEN=TROQUE_A_SENHA
az container show --resource-group encurtador-rg --name encurtador --query ipAddress.fqdn --output tsv
```

O último comando mostra o endereço. Abra-o com `http://` na frente. O passo a passo completo, com soluções de erros, está em [GUIA_DO_GRUPO.txt](GUIA_DO_GRUPO.txt).

_(Pedro: colocar aqui os prints do Azure)_

## Organização do código

| Pasta | Conteúdo |
|---|---|
| `server` | API e redirecionamento (Node, Express, TypeScript) |
| `client` | Interface (React) |
| `tests` | Testes automáticos |
| `scripts` | Teste de carga |
