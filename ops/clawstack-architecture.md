# ClawStack — Arquitetura

## Componentes

- OpenClaw Gateway 2026.9.8 em 127.0.0.1:18789.
- Claw3D 0.1.4 em 127.0.0.1:3000.
- Clawmasters Mission Control 0.1.0 em 127.0.0.1:3020.
- WSL2 Ubuntu 24.04 como ambiente Linux do stack.
- Ollama 0.34.0 no Windows com llama3.2:3b, acessível ao WSL por proxy local.

## Fluxo

Browser -> Claw3D -> OpenClaw Gateway -> agentes/modelos.

Mission Control -> leitura read-only do openclaw.json, SQLite de sessões, SQLite de cron, tarefas, projetos, memória e artefatos.

## Frota

Claw, Produto, Frontend, Backend, QA, DevOps, Conteúdo, Tráfego e Raspador.
