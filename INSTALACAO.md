# Instalação do ClawStack

## Conteúdo e requisitos

O pacote contém os fontes completos de Claw3D e Mission Control, assets, testes, Dockerfiles e scripts operacionais. Docker Desktop com engine Linux/WSL2 e Docker Compose 2.24 ou posterior são necessários para o Compose fornecido. O primeiro build usa Internet para npm e pacotes do sistema. O Node.js usado pelas imagens é da série 24.

Credenciais, cookies, autenticação GitHub, estado do Gateway, agentes, sessões e memórias são privados e não acompanham o código. O ZIP não substitui um backup dos volumes de uma instalação existente. O arquivo opcional `docker/openclaw/openclaw-installed-2026.9.8.tgz`, quando presente no pacote local, é um backup de dependências instaladas; o Dockerfile instala a versão 2026.9.8 pelo npm e não usa esse arquivo. Imagens-base e pacotes apt não estão congelados por digest; não se promete reprodução binária idêntica.

## Instalação existente neste computador

Use o diretório de Compose que já contém sua configuração privada, não uma cópia nova apontando inadvertidamente para outros volumes. Preserve os nomes `clawstack-openclaw-state` e `clawstack-gh-config` ou os valores personalizados existentes em `.env`.

```powershell
docker compose config --quiet
docker compose up -d --no-build
docker compose ps
```

O script `ops/start-clawstack-docker.ps1` é o launcher da instalação homologada com os cinco serviços, projeto `clawstack`, portas padrão e imagens já construídas. Ele não se adapta a portas personalizadas nem à ausência do Ollama e pode recriar contêineres em sua recuperação automática; não é um instalador nem um comando de diagnóstico somente leitura. Para configurações diferentes, use diretamente o Compose. Não remova os volumes para atualizar a aplicação. Os arquivos systemd e smokes com caminhos `/root/clawstack/...` em `ops/` são ferramentas legadas da instalação WSL anterior.

## Instalação nova

Execute os comandos na pasta que contém `compose.yaml`. Criar os volumes abaixo preserva um volume que já exista; isso não importa os dados de outro computador.

```powershell
docker volume create clawstack-openclaw-state
docker volume create clawstack-gh-config
docker compose config --quiet
docker compose --parallel 1 build
```

As portas e nomes padrão já funcionam sem `.env`. Para personalizá-los, copie `.env.example` para `.env` e revise seus valores. Se precisar de opções ou segredos específicos do Studio, copie `claw3d/.env.example` para `claw3d/.env.local`; o Compose permite que esse arquivo não exista.

Em máquinas com pouca memória disponível para o Docker, evite builds simultâneos com outros trabalhos pesados. Nesta verificação houve perda de comunicação com a VM durante a reconstrução; não foi determinada a causa exata. O Docker Desktop foi recuperado sem reset de volumes. A retomada do Claw3D usou etapas sequenciais e os limites de recurso do `docker build` disponível nesta máquina. Consulte `docker build --help` antes de usar `--resource` em versões diferentes:

```powershell
docker build --target deps --resource memory=768m --resource cpu-quota=100000 -t clawstack-claw3d:build-deps ./claw3d
docker build --target builder --resource memory=1536m --resource cpu-quota=150000 -t clawstack-claw3d:build-check ./claw3d
docker build --resource memory=1536m --resource cpu-quota=150000 -t clawstack-claw3d:latest ./claw3d
```

Execute cada comando somente após o anterior terminar. Esses limites refletem a verificação local e podem precisar de ajuste em outro computador. Eles não limitam permanentemente os serviços do Compose. Falha de build não deve ser tratada apagando volumes de produção.

Em uma instalação realmente nova, configure o OpenClaw pelo assistente interativo antes de subir o Gateway. Escolha seu provedor/modelo e configure suas próprias credenciais. O modo `lan` abaixo permite a comunicação interna entre contêineres; as portas do host continuam publicadas em `127.0.0.1`.

```powershell
docker compose run --rm --no-deps openclaw openclaw onboard --mode local --gateway-bind lan --gateway-port 18789 --skip-daemon --skip-ui --skip-health
docker compose up -d openclaw claw3d studio-bridge mission-control
docker compose ps
```

Não execute onboarding nem reset sobre um volume de produção já configurado. Telegram, GitHub, integrações de voz e o conjunto de agentes precisam de sua própria configuração; copiar o código não autentica esses serviços. Para o GitHub, o Studio usa o `gh` configurado dentro do contêiner Claw3D e preservado no volume `clawstack-gh-config`. Configure-o pelo fluxo interativo `docker compose exec claw3d gh auth login`, quando necessário.

O `ollama-bridge` é opcional e espera um Ollama do host acessível ao Docker por `host.docker.internal:11434`. Com esse serviço já disponível, inicie o bridge com `docker compose up -d ollama-bridge`. Sem Ollama, inicie apenas os quatro serviços indicados acima; a configuração deste projeto não ativa fallback automático de modelo.

## Acessos e verificação

No computador que executa o Docker:

- Escritório: http://localhost:3000/office
- Cérebro: http://localhost:3000/office/brain
- Editor: http://localhost:3000/office/builder
- Agentes: no escritório; http://localhost:3000/agents redireciona para ele.
- Mission Control: http://localhost:3020
- Gateway: http://localhost:18789

```powershell
Invoke-WebRequest http://localhost:3000/api/health
Invoke-WebRequest http://localhost:3020/api/health
docker compose exec mission-control npm run check
```

Abra o escritório, aguarde a conexão, confirme os agentes, clique em Cérebro e volte ao escritório. Um healthcheck saudável não valida inferência de modelos nem entrega de mensagens. O Mission Control deve informar `openclaw-readonly` para representar os dados reais; `demo` não comprova a integração com seu Gateway. Em uma instalação nova o número de agentes e memórias dependerá do seu próprio estado.

As portas padrão não ficam disponíveis para outros dispositivos da rede local. Acesso por LAN requer uma configuração deliberada de autenticação, origem e publicação; trocar `localhost` pelo IP do computador não altera o bind.

## Testes de código

No diretório `claw3d/`, após `npm ci --ignore-scripts`:

```text
npm run test -- --run --maxWorkers=1
npm run lint
npm run typecheck
npm run build -- --webpack
```

No diretório `mission-control/`: `npm run check:syntax`, `npm run check` com o servidor ativo, e `npm run check:security` em bash. Na raiz: `node --test ops/sync-mission-tasks.test.cjs` testa o importador sem tocar nas APIs reais.

O script `ops/sync-mission-tasks.cjs` importa tarefas do snapshot do Mission Control para o Claw3D. Executá-lo grava no task store; não é uma verificação somente leitura nem uma sincronização bidirecional. A disponibilidade do Kanban depende da habilidade TASK-MANAGER no workspace correto. As proteções que impedem instalar habilidades na raiz compartilhada do Gateway devem ser mantidas.
