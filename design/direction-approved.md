# Direção aprovada

- **Escolha:** Dir-1 · Sinal ao vivo (`design/design-demos/dir-1.html`)
- **Original do usuário (2026-12-18):** "http://127.0.0.1:4100/design-demos/dir-1.html vamos com essa"
- **Mostradas:** dir-1, dir-2, dir-3. Capturas em `design/design-demos/shots/dir-N-{top,full,xray,mobile}.png`

## Assumptions (no lugar das perguntas de checkpoint)
1. Os tokens `--vv-*` são do host: ficam no CSS global de cada shell. Os remotos usam só classes `.vv-<componente>__*` e consomem os tokens.
2. O CSS de cada remoto é publicado pelo registry como artefato próprio (imutável, com hash e SRI), então a mudança de estilo também chega em runtime, sem rebuild do app.
3. As fotos ficam no registry (`/assets/img`), não no app. Os créditos estão em `design/assets/CREDITS.md`.
4. As fontes vêm do `next/font/google` (self-hosted no build do shell), não de um link externo.
5. O Raio-X é do host: lê os `data-remote-*` que o runtime já coloca nas fronteiras. Não é um mock.
6. Os nomes inventados pelo rascunho (recommendations@2.0.0, render ms) saem. O slot quebrado do Lab usa o fallback real do runtime.

## Atualização: shadcn/ui (2026-12-19)
- Pedido do usuário: "commita antes e aplica o shadcn" (a empresa usa shadcn).
- Componentes: os oficiais do shadcn (new-york v4), com as personalizações da direção comentadas em cada arquivo. O projeto é novo e não segue configuração de outros repositórios.
- A direção visual continua a mesma; os tokens viraram as variáveis do tema shadcn (`packages/ui/src/styles/tokens.css`) e os componentes do host e dos remotos passaram a usar Button/Card/Badge/Skeleton.
- O CSS de cada remoto é gerado pelo Tailwind na publicação, isolado com `@scope`.
