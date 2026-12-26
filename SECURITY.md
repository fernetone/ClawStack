# Segurança e privacidade do ClawStack

## Código público e estado privado

O repositório contém fontes, configurações de exemplo e registros técnicos. O estado de uma instalação deve permanecer separado:

- Não versionar `.env`, tokens de provedores, arquivos de autenticação GitHub ou cookies.
- Não incluir volumes do Gateway, chaves de dispositivos, memórias, transcrições, cadastros ou bancos de sessões.
- Não publicar logs brutos, capturas do painel ou exports sem revisar os dados.
- Os exemplos de ambiente não devem receber credenciais reais antes de um commit.

Os registros históricos de validação descrevem uma instalação e uma data específicas. As contagens operacionais pessoais foram omitidas na edição pública dos relatórios principais; os resultados e as ressalvas de testes foram preservados.

## Execução

As portas do Compose ficam em loopback por padrão. Acesso por LAN ou internet exige uma configuração deliberada de autenticação, origens, transporte e permissões. Não publique gateways ou interfaces de controle apenas alterando o bind.

Os scripts de inicialização e importação podem modificar contêineres ou tarefas. Leia [INSTALACAO.md](INSTALACAO.md) antes de executá-los sobre um ambiente existente.

Use dados fictícios e um ambiente separado ao demonstrar o projeto. A execução do pipeline de código não usa credenciais de provedores nem os volumes privados da mantenedora.

## Divulgação responsável

Não publique segredos ou dados pessoais em issues. Para contato reservado com a mantenedora, use [fernandabarros.tech](https://fernandabarros.tech/).

Se uma credencial tiver sido exposta, revogue-a ou substitua-a no provedor. Apagar arquivos da versão atual ou tornar um repositório privado não elimina cópias anteriores nem invalida uma credencial.

## Avisos dos componentes

- [Claw3D](claw3d/SECURITY.md)
- [Mission Control](mission-control/SECURITY.md)

As verificações registradas não representam uma certificação de que todas as dependências, imagens e configurações possíveis estejam livres de vulnerabilidades.
