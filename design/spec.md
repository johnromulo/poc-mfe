# Spec de design — Vitrine Viva (POC de micro front-ends em runtime)

> Método: huashu-design (três direções → escolha → execução). Este arquivo diz **o que** a interface precisa dizer, não como ela parece.

## O que é
Uma loja fictícia, **Vitrine Viva**, montada com micro front-ends Next.js (zonas Home e Checkout) cujos
**microcomponentes chegam em runtime** de um registry assinado (Ed25519 + SRI), sem rebuild dos apps.
Ela vai ser apresentada numa reunião técnica na segunda-feira (engenharia + liderança).

## Público e cenário
- Telão / projetor e notebook, 1440×900. Plateia técnica, mas também gestores.
- A pessoa que apresenta navega ao vivo: Home → adiciona ao carrinho → Checkout; abre o Laboratório.

## A interface tem dois trabalhos
1. **Parecer uma loja de verdade**: produtos com foto, preço em R$, carrinho que funciona.
2. **Tornar o invisível visível**: um modo **Raio-X** (um botão de alternância, sempre no mesmo lugar)
   que revela onde cada microcomponente remoto começa e termina e mostra os metadados reais dele:
   `nome@versão`, tipo (`island` / `client` / `rsc`), estratégia de hidratação, tempo de render (ms),
   status (`ssr` → `hydrated`), origem (`registry :4001` ou `rsc :4002`).
   Com o Raio-X desligado, a loja parece uma loja comum: essa é a mensagem (o usuário não percebe a fronteira).

## Conteúdo real (use exatamente)
- Marca: **Vitrine Viva**. Navegação: Início · Laboratório · Carrinho (badge com contagem).
- Banner (remoto `promo-banner@1.0.0`, island, sem hidratação): título "Semana dos componentes",
  subtítulo "Esta vitrine foi publicada em runtime: nenhum app foi recompilado."
- Produtos em destaque (remoto `product-card@1.2.0`, island, hidrata ao ficar visível; cacheado com `use cache`):
  - Tênis Runner, R$ 399,90 — `assets/img/tenis-runner.jpg`
  - Mochila Trilha, R$ 249,00 — `assets/img/mochila-trilha.jpg`
  - Relógio Smart, R$ 899,00 — `assets/img/relogio-smart.jpg`
  - Fone Studio, R$ 329,50 — `assets/img/headphone-dj.jpg`
  Cada card: foto, nome, preço, seletor de quantidade (− 1 +), botão "Adicionar".
- Badge do carrinho (remoto `cart-badge@1.1.0`, island, hidrata no idle).
- Laboratório — "Os três tipos de microcomponente", lado a lado, o mesmo product-card entregue de 3 formas:
  - **island**: HTML do servidor + raiz React própria hidratada no cliente.
  - **client**: módulo ESM baixado em runtime, roda dentro da árvore React do host.
  - **rsc**: React Server Component renderizado no servidor do registry e enviado como Flight; o estoque
    e o token da API ficam no servidor. Vitrine RSC "Treino" (Tênis Court R$ 349,00 `tenis-court.jpg`,
    Relógio Smart R$ 899,00) e "Casa" (Costela-de-adão R$ 189,00 `vaso-costela.jpg`,
    Planta suspensa R$ 79,90 `planta-suspensa.jpg`, Fone Compacto R$ 149,00 `fone-studio.jpg`), cada item com selo de estoque
    ("3 em estoque", "últimas unidades", "esgotado") e horário "renderizado no registry às 18:42:07".
- Checkout (zona separada, `cart-summary@1.0.0`): itens, quantidade, total, "Finalizar pedido". (Não precisa entrar nos rascunhos.)
- Estado de falha: um slot com componente inexistente mostra um fallback discreto
  ("Componente indisponível. O resto da página continua funcionando.").

## Formato dos rascunhos (igual nas três direções)
- Um HTML único por direção em `design-demos/dir-N.html`, largura de referência **1440**, responsivo até 375.
- Deve conter: cabeçalho, banner, grade de 4 produtos, a faixa do Laboratório (3 tipos + uma vitrine RSC) e o slot de fallback.
- **Raio-X funcional** (botão que liga/desliga; pode começar desligado; a captura de tela "on" é obrigatória).
- Botões de quantidade e "Adicionar" funcionam e atualizam o badge (JS simples no próprio arquivo).
- Imagens: os arquivos em `design/assets/img/` (caminho relativo `../assets/img/…`). Nada de emoji no lugar de foto.
- Fontes via Google Fonts estão OK (depois viram `next/font`). Sem Inter/Roboto como fonte principal.

## Restrições técnicas que o design deve respeitar (vão virar código)
- Os componentes remotos são renderizados por apps diferentes e chegam em runtime: **todo estilo de componente
  precisa ser expressável com classes escopadas + CSS custom properties** (tokens) que o host define.
  Nada de depender de CSS global do host além dos tokens.
- Corpo ≥14px (mobile 16), rótulos ≥12px, contraste ≥4.5:1, alvos clicáveis ≥44px.
- Dados: não inventar métricas, avaliações nem logos de clientes.
