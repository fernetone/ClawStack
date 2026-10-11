# ClawStack — Docker Runtime

Estado validado em 11/10/2026 após a migração do runtime WSL/systemd para Docker Desktop.

## Serviços

O Compose `clawstack` executa cinco containers:

- `openclaw` — Gateway OpenClaw na porta interna `18789`.
- `claw3d` — aplicação Claw3D em loopback interno `3000`.
- `studio-bridge` — expõe o Claw3D pelo namespace compartilhado na porta interna `13000`.
- `mission-control` — Mission Control na porta interna `3020`.
- `ollama-bridge` — encaminha o Ollama do host (`host.docker.internal:11434`) para `127.0.0.1:11435` no namespace compartilhado.

As portas publicadas permanecem restritas ao host:

- `127.0.0.1:18789` → OpenClaw Gateway.
- `127.0.0.1:3000` → Claw3D via `studio-bridge`.
- `127.0.0.1:3020` → Mission Control.

## Persistência e segredos

Os volumes externos de produção são:

- `clawstack-openclaw-state` → `/root/.openclaw`.
- `clawstack-gh-config` → `/root/.config/gh`.

`claw3d/.env.local` permanece somente no host e é ignorado pelo Git. Não versionar tokens OpenAI, Telegram, GitHub ou qualquer conteúdo dos volumes.

## Operação

O host de produção usa `COMPOSE_PROJECT_NAME=clawstack` e as portas padrão `18789`, `3000` e `3020`. Todos os containers usam `restart: unless-stopped`.

Os antigos units `openclaw-gateway.service`, `claw3d.service` e `clawmasters-mission-control.service` foram preservados no WSL, porém ficaram `disabled` e `inactive` após o cutover. Não executar systemd e Docker simultaneamente nas mesmas portas.

## Gate pós-cutover

Validado após a migração:

- OpenClaw `healthy`, GPT-6 Astra carregado e Telegram conectado.
- Claw3D `/api/health` OK.
- GitHub `ready=true` / `authState=ready` para `fernetone/ClawStack`.
- Task store: 7 tasks.
- Mission Control: 9 agentes, 11 crons, 7 tasks, integração OK e pricing coverage 100%.
- Ollama bridge: `llama3.2:3b` acessível.
- Codex gerenciado presente em `/root/.openclaw/npm/projects/...`.
