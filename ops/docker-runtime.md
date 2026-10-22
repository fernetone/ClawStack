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

## Boot e recuperação automática

O Gateway usa `hostname: clawstack-openclaw`. O hostname fixo é necessário porque o ownership lease persistido no SQLite registra o hostname do processo; com hostname aleatório de container, uma recriação podia fazer o lease anterior parecer pertencer a outro host e bloquear a nova instância até o TTL de 5 minutos expirar.

O serviço OpenClaw também usa `stop_grace_period: 6m`, alinhado ao orçamento de shutdown anunciado pelo Gateway (~325 s), evitando encerramentos prematuros com `Exit 137`.

O `studio-bridge` possui healthcheck HTTP próprio em `/api/health`. Isso detecta a condição em que a porta 3000 aceita a conexão TCP, mas não consegue entregar resposta do Claw3D por ter ficado presa a um namespace antigo.

O script `ops/start-clawstack-docker.ps1` inicia o Docker Desktop quando necessário, aguarda o engine, sobe o Compose sem rebuild, espera o Gateway ficar healthy, reconcilia os dependentes e usa recriação limpa apenas como fallback. Os volumes externos não são removidos, portanto token, identidade do proxy, estado do OpenClaw e autenticação do GitHub permanecem persistentes.

Na estação Windows homologada, um launcher oculto no Startup do usuário chama esse fluxo no logon. O teste real de `docker desktop restart` seguido pelo launcher restaurou os cinco containers para `healthy`, com HTTP 200 em 3000/3020, token do Claw3D preservado e Telegram conectado.

