# ---------- Etapa 1: compilar ----------
# Imagem pequena do Linux (Alpine) com Node 22. "AS build" dá nome à etapa.
FROM node:22-alpine AS build
# Pasta de trabalho dentro do container.
WORKDIR /app
# Copia só a lista de dependências, para o Docker reaproveitar a próxima camada.
COPY package.json package-lock.json ./
# Instala exatamente as versões do package-lock.json.
RUN npm ci
# Copia o código do servidor e da interface.
COPY server ./server
COPY client ./client
# Compila TypeScript e React para a pasta dist.
RUN npm run build

# ---------- Etapa 2: imagem final ----------
# Começa de novo, sem as ferramentas de compilação.
FROM node:22-alpine
# Avisa às bibliotecas que é ambiente de produção.
ENV NODE_ENV=production
# Porta e arquivo do banco (podem ser trocados ao rodar o container).
ENV PORT=3000
ENV DB_PATH=/data/encurtador.db
WORKDIR /app
COPY package.json package-lock.json ./
# Instala só o que o servidor usa para rodar e limpa o cache do npm.
RUN npm ci --omit=dev && npm cache clean --force
# Traz da etapa 1 apenas o resultado compilado.
COPY --from=build /app/dist ./dist
# Cria a pasta do banco e a entrega ao usuário comum "node".
RUN mkdir /data && chown node:node /data
# A partir daqui nada roda como administrador (root).
USER node
# Documenta a porta usada pela aplicação.
EXPOSE 3000
# O Docker pergunta a cada 30 s se a aplicação responde.
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s CMD wget -q -O /dev/null http://127.0.0.1:$PORT/health || exit 1
# Comando que inicia a aplicação.
CMD ["node", "dist/server/index.js"]
