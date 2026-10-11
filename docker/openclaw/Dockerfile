FROM node:24-slim

ENV NPM_CONFIG_FETCH_RETRIES=5
ENV NPM_CONFIG_FETCH_RETRY_FACTOR=2
ENV NPM_CONFIG_FETCH_RETRY_MINTIMEOUT=10000
ENV NPM_CONFIG_FETCH_RETRY_MAXTIMEOUT=120000
ENV NPM_CONFIG_FETCH_TIMEOUT=300000

RUN apt-get update \
    && apt-get install -y --no-install-recommends \
       ca-certificates curl gh git jq openssh-client procps python3 unzip zip \
    && rm -rf /var/lib/apt/lists/*

RUN --mount=type=cache,id=openclaw-npm,target=/root/.npm \
    npm install -g --allow-scripts=@google/genai,esbuild,koffi,protobufjs,openclaw openclaw@2026.9.8 \
    && openclaw --version

RUN mkdir -p /usr/lib/node_modules \
    && ln -sfn /usr/local/lib/node_modules/openclaw /usr/lib/node_modules/openclaw

ENV HOME=/root
ENV NODE_OPTIONS=--max-old-space-size=2048

EXPOSE 18789

CMD ["openclaw", "gateway", "run", "--port", "18789", "--bind", "lan"]
