# ClawStack

ClawStack é o stack local integrado que reúne:

- **OpenClaw Gateway 2026.9.8** em `127.0.0.1:18789`;
- **Claw3D 0.1.4** em `127.0.0.1:3000`;
- **Clawmasters Mission Control 0.1.0** em `127.0.0.1:3020`;
- **WSL2 Ubuntu 24.04** como ambiente Linux;
- **OpenAI GPT-6 Astra** como rota principal;
- **Ollama** disponível localmente, sem fallback automático;
- **Telegram** e **GitHub** integrados.

## Estrutura

- `claw3d/` — snapshot atual do Claw3D com as integrações e correções do ClawStack.
- `mission-control/` — snapshot atual do Mission Control.
- `ops/` — serviços, scripts operacionais, arquitetura e relatório de validação.

## Estado validado em 11/10/2026

- OpenClaw, Claw3D e Mission Control ativos.
- Claw3D `/api/health`: HTTP 200.
- OpenAI principal: GPT-6 Astra validado sem fallback.
- Telegram ponta a ponta validado.
- GitHub: `ready=true` / `authState=ready`.
- Gateway proxy: 11/11 testes PASS.
- Task/shared store: 23/23 testes PASS.
- Correções de lint desta etapa: 0 erros.
- TypeScript: PASS.
- Build Next.js 16.1.7 com `--webpack`: PASS.
- Testes de regressão das áreas corrigidas: 24/24 PASS.
- Mission Control: 9 agentes, 11 crons, 7 tasks e 100% de cobertura de precificação.

Consulte `ops/clawstack-validation.txt` para os detalhes.

## Pendência conhecida

Há 5 testes unitários reproduzíveis fora da correção de lint atual, concentrados em:

- `useGatewayConnection`;
- controles do `AgentChatPanel`;
- `agentFleetHydration`.

Eles não foram alterados nesta etapa para evitar aumento de escopo sem diagnóstico específico.

## Segurança

Este repositório não deve conter:

- `.env` ou `.env.*`;
- tokens OpenAI, Telegram ou GitHub;
- chaves privadas de device;
- bancos de sessões/memórias;
- cookies, credenciais ou arquivos de autenticação;
- `node_modules`, `.next`, logs ou caches.

As credenciais devem permanecer apenas no ambiente local autorizado.

## Upstreams

Claw3D é baseado em:
`https://github.com/iamlukethedev/Claw3D`

O Mission Control é baseado em:
`https://github.com/futuristasai-git/clawmasters-mission-control`
