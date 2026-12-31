FROM node:22-slim AS web
WORKDIR /app
COPY package.json package-lock.json ./
COPY server/package.json server/
COPY web/package.json web/
COPY e2e/package.json e2e/
RUN npm ci
COPY web web
RUN npm run build -w web

FROM node:22-slim
WORKDIR /app
# The model runs on the CPU, so skip the large GPU files.
ENV NODE_ENV=production ONNXRUNTIME_NODE_INSTALL=skip
COPY package.json package-lock.json ./
COPY server/package.json server/
COPY web/package.json web/
COPY e2e/package.json e2e/
RUN npm ci --omit=dev -w server
# The model is part of the image, so that starting needs no download.
COPY server/src/embeddings.ts server/src/
RUN npx tsx -e "import('./server/src/embeddings.ts').then(({ embed }) => embed(['test']))"
COPY server/src server/src
COPY --from=web /app/web/dist web/dist
USER node
ENV HOST=0.0.0.0 PORT=8080
EXPOSE 8080
WORKDIR /app/server
# Node directly rather than npm, so that it receives the signal to stop.
CMD ["node", "--import", "tsx", "src/main.ts"]
