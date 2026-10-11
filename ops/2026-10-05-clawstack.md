# ClawStack — estado operacional em 05/10/2026

O ambiente local integra OpenClaw 2026.9.8, Claw3D 0.1.4 e Clawmasters Mission Control 0.1.0.

## Componentes

- OpenClaw Gateway: 127.0.0.1:18789, autenticação por token.
- Claw3D: 127.0.0.1:3000, conectado ao Gateway por WebSocket.
- Mission Control: 127.0.0.1:3020, modo openclaw-readonly.
- OpenAI: autenticação concluída; modelo padrão openai/gpt-6-astra.
- Ollama: llama3.2:3b no Windows, exposto ao WSL por proxy local restrito ao adaptador WSL; configurado como fallback.
- Persistência: serviços systemd --user para OpenClaw, Claw3D e Mission Control; keepalive WSL iniciado no login do Windows.

## Frota

Claw, Produto, Frontend, Backend, QA, DevOps, Conteúdo, Tráfego e Raspador.

## Pendências

Validar fallback Ollama ponta a ponta com contexto 16k, retestar OpenAI após o reset do limite da conta e configurar integrações externas/canais.
