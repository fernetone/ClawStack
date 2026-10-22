# ClawStack

ClawStack é o stack local integrado que reúne:

- **OpenClaw Gateway 2026.9.8** em `127.0.0.1:18789`;
- **Claw3D 0.1.4** em `127.0.0.1:3000`;
- **Clawmasters Mission Control 0.1.0** em `127.0.0.1:3020`;
- **WSL2 Ubuntu 24.04** como ambiente Linux;
- **OpenAI GPT-6 Astra** como rota principal;
- **Ollama** disponível localmente, com fallback automático deliberadamente desabilitado;
- **Telegram** e **GitHub** integrados.

## Estrutura

- `claw3d/` — snapshot homologado do Claw3D com as integrações e correções do ClawStack.
- `mission-control/` — snapshot homologado do Mission Control.
- `ops/` — serviços, scripts operacionais, arquitetura e relatório de validação.

## Instalação e operação

Consulte [INSTALACAO.md](INSTALACAO.md) para preparar uma instalação nova ou reutilizar os volumes existentes. O pacote de código não inclui credenciais, agentes ou memórias privadas. As portas do Compose são publicadas somente em loopback no computador que executa o Docker.

O arquivo `claw3d/.env.local` é opcional no Compose. Exemplos sem credenciais estão em `.env.example`, `claw3d/.env.example` e `mission-control/.env.example`.

## Histórico de validação em 11/10/2026

- OpenClaw, Claw3D e Mission Control: ativos após cold restart real.
- Claw3D `/api/health`: HTTP 200.
- Mission Control `/api/health`: HTTP 200 / healthy.
- OpenAI principal: `main -> openai/gpt-6-astra`, sem reroute e sem fallback.
- Telegram: configurado, conectado e entrega ponta a ponta confirmada após cold restart.
- GitHub: `ready=true` / `authState=ready`.
- Suíte unitária completa do Claw3D: **171/171 arquivos e 1078/1078 testes PASS**.
- ESLint global: **0 erros / 25 warnings**.
- TypeScript: PASS.
- `git diff --check`: PASS.
- Build Next.js 16.1.7 com `--webpack`: PASS.
- Gateway proxy: 11/11 testes PASS.
- Auditoria pós-restart de proxy/task store: 34/34 testes PASS.
- Task board do ClawStack: 7/7 tasks concluídas.
- Mission Control: 9 agentes, 11 crons, 7 tasks e 100% de cobertura de precificação.
- Mission Control security scan: PASS.
- Device pairing pendente: 0.

Consulte `ops/clawstack-validation.txt` para a evidência detalhada.

## Status do projeto

Os resultados acima descrevem a instalação e a data indicadas, não uma garantia de todos os fluxos em qualquer ambiente. A verificação atual está em [ops/VALIDACAO_FINAL_2026-10-22.md](ops/VALIDACAO_FINAL_2026-10-22.md), com os testes executados e as limitações observadas. O Mission Control apresenta um snapshot de tarefas separado; a importação para o Claw3D é uma operação explícita e unidirecional.

## Segurança

Este repositório não deve conter:

- `.env` ou `.env.*` com valores privados; exemplos sanitizados `.env.example` podem ser versionados;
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
