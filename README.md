# ClawStack — Integração local de agentes e interfaces

Ambiente de integração e operação de agentes que reúne OpenClaw, Claw3D e Clawmasters Mission Control, com execução em Docker, personalização de interface e ferramentas de diagnóstico.

**Docker · Node.js · TypeScript · React · Next.js · WebSocket · PowerShell**

[Instalação](INSTALACAO.md) · [Contribuições desta versão](#contribuições-desta-versão) · [Créditos e licenças](THIRD_PARTY_NOTICES.md) · [Segurança](SECURITY.md)

## Objetivo

Organizar componentes de um ambiente de agentes em uma instalação local reproduzível, mantendo a comunicação entre serviços, a configuração privada e as ferramentas de operação separadas do código público.

**Integração e manutenção desta versão: Fernanda Barros — [@fernetone](https://github.com/fernetone).**

ClawStack é um projeto de integração e customização. Claw3D, Clawmasters Mission Control e OpenClaw são projetos de terceiros, identificados abaixo. As interfaces e funcionalidades originais desses componentes não são apresentadas como criação integral da mantenedora.

## Contribuições desta versão

| Área | Trabalho integrado ao ClawStack |
| --- | --- |
| Ambiente | Compose com serviços, volumes e portas locais; instruções de instalação e preservação de estado |
| Integrações | Comunicação entre Studio, Gateway e Mission Control; bridges e ferramentas operacionais |
| Interface | Adaptações em português e ajustes no escritório e no grafo de memória |
| Tarefas | Importador explícito do snapshot do Mission Control para o task store do Claw3D |
| Qualidade | Testes de regressão, verificações de contratos e documentação de falhas e limites |
| Segurança de distribuição | Exclusões de arquivos privados, exemplos de ambiente e separação do estado de execução |

Os detalhes das alterações e os resultados históricos estão em [ops/VALIDACAO_FINAL_2026-10-22.md](ops/VALIDACAO_FINAL_2026-10-22.md). As contagens de testes desse documento correspondem à data da verificação indicada, não a uma garantia contínua de funcionamento.

## Componentes e arquitetura

```mermaid
flowchart TD
    A["Claw3D: interface do Studio"] --> B["OpenClaw Gateway"]
    C["Mission Control"] --> B
    D["Bridges e scripts de operação"] --> B
    B --> E["Provedores e integrações configurados"]
```

| Componente | Papel |
| --- | --- |
| OpenClaw Gateway | Runtime de agentes, instalado separadamente pelo ambiente |
| Claw3D | Interface 3D, navegação, interação e proxy WebSocket |
| Clawmasters Mission Control | Leitura e apresentação do estado do ambiente |
| Studio bridge e Ollama bridge | Integrações auxiliares; Ollama é opcional |
| Scripts em `ops/` | Inicialização, diagnóstico, importação e verificações |

As portas do Compose são publicadas em loopback por padrão. Credenciais, agentes, memórias e sessões pertencem ao ambiente privado de cada instalação.

## Começar

Requisitos: Docker Desktop com engine Linux/WSL2, Docker Compose 2.24+ e recursos disponíveis para os builds. O uso dos provedores e das integrações exige configuração própria.

Siga [INSTALACAO.md](INSTALACAO.md), que diferencia uma instalação nova de uma instalação já configurada. Não execute onboarding ou remoção de volumes sobre uma instalação existente para experimentar o projeto.

| Interface local | Endereço padrão |
| --- | --- |
| Escritório | http://localhost:3000/office |
| Grafo de memória | http://localhost:3000/office/brain |
| Mission Control | http://localhost:3020 |

## Verificações de código

No diretório `claw3d/`, com Node.js 24:

```powershell
npm ci --ignore-scripts
npm run lint
npm run typecheck
npm run test -- --run --maxWorkers=2
npm run build -- --webpack
```

Na raiz:

```powershell
node --test ops/sync-mission-tasks.test.cjs
```

No diretório `mission-control/`:

```powershell
npm run check:syntax
```

O pipeline da aba **Actions** executa as verificações de código sem autenticar provedores ou acessar os volumes privados de uma instalação.

## Limites conhecidos

- Um healthcheck bem-sucedido não comprova inferência, entrega de mensagens ou todos os fluxos da interface.
- O Kanban depende da habilidade TASK-MANAGER no workspace correto; sua operação real não está homologada no registro de validação.
- As fontes de tarefas do Mission Control e do Claw3D são distintas. A importação é explícita e unidirecional.
- A busca semântica tem latência inicial documentada e houve intermitências de conexão na instalação avaliada.
- Há dívida técnica e avisos de ferramentas de desenvolvimento descritos no relatório de validação.
- O código público não disponibiliza uma instância de produção nem o ambiente pessoal da mantenedora.

## Estrutura e créditos

- `claw3d/`: snapshot adaptado do [Claw3D](https://github.com/iamlukethedev/Claw3D).
- `mission-control/`: snapshot adaptado do [Clawmasters Mission Control](https://github.com/futuristasai-git/clawmasters-mission-control).
- `ops/`: automações de integração, instalação e verificação.
- `docker/` e `compose.yaml`: configuração dos contêineres e serviços.

Consulte [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) para os avisos de autoria e as licenças dos componentes. As marcas e os materiais dos projetos originais continuam pertencendo aos seus respectivos titulares.
