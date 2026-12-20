# Arquitetura — micro front-ends com componentes em runtime

Este documento vai do macro ao micro. Cada seção corresponde a uma página do diagrama
[`arquitetura.drawio`](./arquitetura.drawio), que abre no [draw.io](https://app.diagrams.net) (desktop
ou web) e na extensão "Draw.io Integration" do VS Code.

| Página do diagrama | Seção |
|---|---|
| 1 · Visão macro | [1. As peças e quem fala com quem](#1-as-peças-e-quem-fala-com-quem) |
| 2 · Repositórios e builds | [2. Repositórios e formato de build](#2-repositórios-e-formato-de-build) |
| 3 · Publicação de uma versão | [3. Como um componente é publicado](#3-como-um-componente-é-publicado) |
| 4 · Uma requisição em runtime | [4. Como um componente chega à página](#4-como-um-componente-chega-à-página) |
| 5 · Versões por micro front-end | [5. Versões por micro front-end](#5-versões-por-micro-front-end) |
| 6 · Segurança e isolamento | [6. Segurança e isolamento](#6-segurança-e-isolamento) |
| 7 · Estrutura de um componente | [7. Estrutura de um componente](#7-estrutura-de-um-componente) |
| 8 · Componente dentro de componente e dados | [8. Componente dentro de componente e dados compartilhados](#8-componente-dentro-de-componente-e-dados-compartilhados) |
| 9 · Times | [9. Times: apps, componentes e donos](#9-times-apps-componentes-e-donos) |
| 10 · Hub | [10. Hub: os times publicam no próprio ambiente](#10-hub-os-times-publicam-no-próprio-ambiente) |
| 11 · API mock | [11. Dados por API (mock): SSR e browser](#11-dados-por-api-mock-ssr-e-browser) |
| 12 · Comandos | [README: Tudo com um comando](../README.md#tudo-com-um-comando) |
| 13 · Esqueleto | [Esqueleto de carregamento do próprio componente](#esqueleto-de-carregamento-do-próprio-componente-sem-cls) |
| 14 · App mobile | [12. App mobile: um app na loja, cada time entrega o dele](#12-app-mobile-um-app-na-loja-cada-time-entrega-o-dele) |
| 15 · OTA no app | [12. App mobile](#ota-de-um-componente-o-mesmo-fluxo-da-web) |

---

## 1. As peças e quem fala com quem

São quatro peças com responsabilidades separadas:

| Peça | O que é | Onde roda (POC) |
|---|---|---|
| **Micro front-ends** | Apps Next 16 por área do site. Cada um no seu repositório e com seu deploy. | `shell-home` :3000 (zona raiz) · `shell-checkout` :3001 (`/checkout`) |
| **Motor** | Biblioteca que busca, valida e renderiza componentes remotos. Vai dentro de cada micro front-end. | `@poc/remote-runtime` + `@poc/remote-next` |
| **Hub** (`platform/registry`) | Liga os times: cadastro, sincronização (puxa do ambiente de cada time), validação global, manifesto global assinado, cache de artefatos e repasse de RSC/dados. | :4001 (ambientes dos times na POC: :4011, :4021, :4031) |
| **Componentes** | Os microcomponentes de cada time (banner, card, carrinho...). Publicados no registry. | `teams/<time>/components/*` |

Numa visita à Home:

1. O browser pede a página ao micro front-end.
2. O micro front-end, pelo motor, busca o **manifesto assinado** e o **bundle SSR** do componente no
   registry e renderiza o HTML.
3. Componentes do tipo RSC são executados **no registry**: o app manda as props e recebe um stream Flight.
4. O browser baixa do registry o JS de hidratação, o CSS e as fotos, sempre com verificação de integridade (SRI).

Quando um componente é publicado, o registry avisa os micro front-ends por um **webhook assinado**, que
invalida o cache. **Nenhum app é recompilado.**

Multi-zones: a Home faz rewrite de `/checkout/*` para a zona de checkout. Para o usuário é um site só;
por trás são dois apps.

## 2. Repositórios e formato de build

O monorepo (pnpm + Turborepo) existe só para organizar a POC. Na empresa ele vira repositórios
independentes, e nada quebra, porque a ligação entre eles é runtime (URL do registry + chave pública):

| Repositório | Fonte | Build | Saída | Quem consome |
|---|---|---|---|---|
| **Motor** | `sdk/remote-runtime/src/*.ts`, `sdk/remote-next/src/*.ts(x)` | `tsc` | `dist/*.js` + `.d.ts` | npm interno → micro front-ends |
| **Componentes** | `teams/<time>/components/<nome>/src/index.tsx` + `package.json` (`version`, `mfe`) | publish do registry: esbuild + Tailwind CLI | artefatos `<versão>-<hash>.*` | os apps, **em runtime** |
| **Registry** | `platform/registry/src/*.ts` | `tsc` | `dist/publish.js`, `server.js`, `rsc-server.js`, `keygen.js` | CI (publish) + servidores |
| **Micro front-end** | `apps/shell-*/app/**/*.tsx` | `next build` | `.next/` | browser |

`@poc/ui` e `@poc/commerce` também compilam com `tsc` para `dist/`. Os componentes os embutem no
bundle, e os micro front-ends usam `@poc/ui` como pacote npm para o próprio "chrome" (cabeçalho, rodapé, Raio-X).

**Por que o motor é lib e os componentes não?** O motor muda pouco e precisa casar com a versão de
Next/React do app, por isso entra no build. Os componentes mudam toda hora e cada app escolhe a versão,
por isso entram em runtime, protegidos por assinatura e SRI.

Tudo é TypeScript compilado para JavaScript. A única exceção é o `postcss.config.mjs` dos apps, formato
que a integração do Tailwind com o Next espera.

## 3. Como um componente é publicado

Cada componente declara no `package.json` como é publicado:

```jsonc
{
  "name": "@produto/product-card",
  "version": "2.0.0",
  "main": "src/index.tsx",
  "mfe": {
    "kind": "island",            // island | client | rsc
    "hydrate": "visible",        // false | visible | idle | eager
    "preview": {                 // props de exemplo para a tela de versões
      "props": { "id": "previa-tenis", "name": "Tênis Runner", "price": 399.9, "image": "tenis-runner.jpg" },
      "width": 300
    }
  }
}
```

`node dist/publish.js`, que na empresa roda no CI do repositório de componentes, faz:

1. **Descobre** os times (`teams/<time>/team.json`) e os pacotes em `teams/<time>/components/` que têm o campo `mfe` (com `--team`, só os daquele time).
2. **Compila com esbuild**, conforme o tipo:

   | Alvo | Formato | Para quê |
   |---|---|---|
   | `*.server.cjs` | CommonJS, `platform: neutral` | SSR dentro do app (island e client) |
   | `*.client.mjs` | ESM, browser | hidratação no browser |
   | `rsc/*.mjs` | ESM, `conditions: react-server` | executado só no servidor do time dono (o hub repassa) |

   React, `react/jsx-runtime`, `clsx`, `tailwind-merge` e `class-variance-authority` ficam **fora** do
   bundle (*shared scope*): o app entrega a instância dele.
3. **Gera o CSS** com Tailwind v4, só com as classes que aparecem no código que entrou no bundle, sem
   preflight e dentro de `@scope ([data-remote-root="<nome>"])`.
4. **Grava artefatos imutáveis** em `/c/<nome>/<versão>-<hash>.*`, servidos com
   `Cache-Control: immutable` e o `integrity` (sha384) registrado.
5. **Atualiza o `index.json`**, que guarda todas as versões já publicadas. Publicar de novo **a mesma
   versão com outro conteúdo é recusado**: o erro diz qual artefato mudou e pede para subir a versão.
6. **Assina o manifesto** (Ed25519) com todas as versões de todos os componentes.
7. **Dispara o webhook** assinado para os micro front-ends, com os componentes que mudaram.

Formato do manifesto (`/manifest.json`):

```jsonc
{
  "payload": "{...json abaixo...}",
  "signature": "<Ed25519, base64>"
}
// payload:
{
  "schema": 2,
  "registry": "http://localhost:4001",
  "issuedAt": 1797679848000,
  "expiresAt": 1798284648000,          // +7 dias
  "shared": { "react": "^19.0.0", "clsx": "^2.1.0", "tailwind-merge": "^3.0.0", "class-variance-authority": "^0.7.0" },
  "components": {
    "product-card": {
      "latest": "2.0.0",
      "preview": { "props": { "...": "..." }, "width": 300 },
      "versions": {
        "1.4.0": {
          "version": "1.4.0", "kind": "island", "hydrate": "visible", "publishedAt": 1797679076000,
          "server": { "url": ".../c/product-card/1.4.0-a1b2c3d4e5f6.server.cjs", "integrity": "sha384-...", "size": 13033 },
          "client": { "url": ".../c/product-card/1.4.0-....client.mjs", "integrity": "sha384-...", "size": 13663 },
          "css":    { "url": ".../c/product-card/1.4.0-....css", "integrity": "sha384-...", "size": 16137 }
        },
        "2.0.0": { "...": "..." }
      }
    },
    "product-shelf": {
      "latest": "1.6.0",
      "versions": {
        "1.6.0": { "kind": "rsc", "rsc": { "url": "http://localhost:4001/t/produto/rsc/product-shelf/1.6.0-f73232312ae4" },
                   "clientRefs": ["product-card"], "css": { "...": "..." } }
      }
    }
  }
}
```

O estado do registry fica em `platform/registry/storage/`, fora do git:
- `public/` é servido pela CDN;
- `rsc/` só é lido pelo servidor RSC;
- `index.json` guarda todas as versões.

## 4. Como um componente chega à página

No app, um componente remoto é uma linha:

```tsx
<RemoteComponent name="product-card" props={{ id: "tenis", name: "Tênis Runner", price: 399.9 }} fallback={...} />
// ou, com Cache Components (entra na casca estática / PPR):
<CachedRemoteComponent name="promo-banner" props={{ title: "Semana dos componentes" }} />
```

Passo a passo (página 4 do diagrama):

1. **GET /** chega ao micro front-end.
2. `RemoteComponent` (dinâmico) ou `CachedRemoteComponent` (`'use cache'` + tag `remote:<nome>`) chama o motor.
3. **`getManifest()`**: cache de 2 s com *stale-while-revalidate*, `ETag`/304. O I/O usa `node:http`,
   fora do `fetch` do Next.
4. **Validação**:
   - assinatura Ed25519;
   - `expiresAt`;
   - anti-rollback (não aceita manifesto mais antigo que o já visto);
   - origens permitidas;
   - versão do React do registry igual à do app.
5. **Resolução da versão**: o `VersionStore` do app diz se aquele componente usa "a mais recente" ou uma
   versão fixada (ver seção 5). O motor registra que o app usa o componente.
6. **Renderização por tipo**:

   | Tipo | O que acontece | JS no browser |
   |---|---|---|
   | **island** | baixa `server.cjs`, confere o SRI, executa num `vm` (só pode pedir o *shared scope*), `renderToString` → HTML. Hidrata isolado com `hydrateRoot`. | só se `hydrate` ≠ `false` |
   | **client** | o componente vira parte da árvore React do app: `<RemoteClient>` usa `React.use(loadClientComponent)`, com SSR e hidratação junto com o app. | sim |
   | **rsc** | o app faz POST das props ao hub, que repassa ao servidor do time dono; recebe o stream Flight e monta a árvore. Referências `"use client"` (ex.: product-card dentro da vitrine) viram componentes de cliente **na versão que o app escolheu**. | só o dos componentes de cliente referenciados |

7. O HTML sai em streaming (Suspense) com:
   - `<link rel="stylesheet" integrity precedence="remote">` para o CSS de cada componente; o React sobe
     o link para o `<head>`, deduplica e só revela o conteúdo depois que o CSS carregou;
   - uma fronteira com atributos `data-remote-*`, lidos pelo Raio-X.
8. No browser, a ilha hidrata conforme o manifesto (`visible`, `idle`, `eager`):
   1. baixa o `client.mjs`;
   2. confere o SRI;
   3. importa via `blob:`;
   4. recebe React e a base do shadcn de `globalThis.__MFE_SHARED__`.

Se qualquer passo falhar, o app mostra o `fallback` dele dentro da fronteira, e o Raio-X marca
"erro → fallback". A página continua de pé.

### Modo de carregamento (por uso, com padrão do app)

Na página, cada componente remoto entra por um `<RemoteSlot>`. **Cada uso escolhe o seu modo no código**, porque o
mesmo componente pode pedir coisas diferentes conforme a página e o momento; quem não declara segue o **padrão do
app**, escolhido na tela `/config/components` (seção "Carregamento dos componentes"):

| Modo | Como chega | Sem JavaScript | Disponível em |
|---|---|---|---|
| **Streaming** | a casca da página sai na hora; o componente chega em seguida, na mesma resposta, e um script do React o encaixa | não aparece | todos os apps |
| **Cache sob demanda** (ISR) | o primeiro acesso (ou o build) renderiza e guarda; os próximos recebem a página completa do cache. Revalida pelo perfil escolhido (minuto/hora/dia), quando sai versão nova (webhook) e quando a versão muda na tela | aparece | apps com Cache Components (Home) |
| **Bloqueante** | a resposta espera o componente a cada requisição e sai completa | aparece | apps sem Cache Components (Checkout) |

Por que nem todo modo vale em todo app: com Cache Components (PPR), o Next exige `<Suspense>` em volta de
tudo que é dinâmico, então ali o "sem streaming" é o cache. Sem Cache Components não existe cache de
componente, e o "sem streaming" é simplesmente não usar `<Suspense>`.

Componentes que dependem do usuário (o contador do carrinho lê o cookie) não podem ir para um cache
compartilhado: o uso marca `perRequest` e fica sempre em streaming.

```tsx
// app com Cache Components (Home): load "streaming" | "cache", revalidate "minutes" | "hours" | "days"
import { RemoteSlot } from "@poc/remote-next/cached";

<RemoteSlot name="promo-banner" load="cache" revalidate="hours" props={...} />    // campanha: muda pouco
<RemoteSlot name="product-shelf" load="streaming" props={{ category: "treino" }} /> // estoque ao vivo
<RemoteSlot name="product-shelf" props={{ category: "casa" }} />                    // padrão do app
<RemoteSlot name="cart-badge" perRequest props={...} />                             // por usuário

// app sem Cache Components (Checkout, Pedidos): load "streaming" | "blocking"
import { RemoteSlot } from "@poc/remote-next";

<RemoteSlot name="cart-summary" load="blocking" props={...} />     // precisa sair completo
<RemoteSlot name="recommendations" load="streaming" props={...} /> // abaixo da dobra: não segura o primeiro byte
```

| Ordem | Quem decide |
|---|---|
| 1 | `perRequest` → sempre streaming |
| 2 | a escolha **na tela** para aquele local (`place`), no card do componente: "Em uso nestas páginas" |
| 3 | `load` (e `revalidate`) declarado no código |
| 4 | padrão do app, da tela `/config/components` |

Cada `<RemoteSlot>` ganha um nome de local (`place="home.vitrine-treino"`). No card de cada componente, a tela lista
os locais onde ele é usado e, para cada um, os três modos: os que o local não aceita ficam desabilitados, com o
motivo e o que mudar na implementação (por usuário → só streaming; app com Cache Components → sem bloqueante; app sem
Cache Components → sem cache). "Automático" apaga a escolha da tela e volta ao código ou ao padrão. Sem `place`, o
modo daquele uso só muda pelo código. A escolha fica no store de versões do app (`settings.places`).

O tipo de `load` depende do app: num app com Cache Components, `load="blocking"` não compila; sem Cache Components,
`load="cache"` não compila. No build, o `withRemoteComponents` lê os `<RemoteSlot>` da pasta `app/` e a tela mostra
a tabela "Onde cada componente é usado": página, componente, modo efetivo e se veio do código, do padrão ou do
usuário (com arquivo e linha).

#### Esqueleto de carregamento do próprio componente (sem CLS)

No streaming, o espaço do componente fica vazio até ele chegar, e a página "pula" quando ele entra. Cada componente
pode publicar o **próprio esqueleto**, com as mesmas medidas dele:

1. O time escreve `src/skeleton.tsx` (só visual, sem dados) e declara `"mfe": { "skeleton": "dist/skeleton.js" }`.
2. Na publicação, o registry renderiza o esqueleto para HTML (`<versão>-<hash>.skeleton.json`), com SRI, no manifesto
   assinado. Ele faz parte da versão: mudar o esqueleto pede versão nova. Não pode ter `<script>` nem handler inline.
3. O app baixa uma vez por versão (pelo hub, conferindo o hash) e **guarda dentro do projeto**:
   `.remote/skeletons/<nome>@<versão>.json`. Daí em diante lê dessa cópia local, sem rede. No build, os esqueletos
   já são baixados; quando sai versão nova, o webhook baixa o dela.
4. O `<RemoteSlot>` em streaming usa esse esqueleto como `fallback` (dentro da raiz `data-remote-root`, com o CSS
   do componente). `loading={...}` troca por outro; `loading={null}` desliga.

No modo cache sob demanda não há esqueleto: o componente já sai pronto na casca (por isso ele fica sem `<Suspense>`;
com um `<Suspense>` em volta, o Next adiaria o componente para o streaming).

Medido na POC (Home em produção, parado na vitrine): esqueleto e componente com a mesma altura (vitrine 577 px,
recomendações 510 px) e CLS de 0,032 para 0,018. Publicam esqueleto: product-shelf 1.11.2, recommendations 1.2.0 e
order-tracker 1.2.0.

Medido na POC (produção, mediana de 5 requisições):

| | Primeiro byte | Resposta completa |
|---|---|---|
| Home em streaming | 8 ms | 926 ms (vitrine RSC com 900 ms simulados) |
| Home em cache sob demanda | 2 ms | 10 ms |

## 5. Versões por micro front-end

- O registry guarda **todas** as versões. Publicar a 2.0.0 não mexe em quem está na 1.4.0.
- Cada micro front-end escolhe, por componente:
  - **Sempre a mais recente** (padrão): uma versão nova entra sozinha, sem deploy, via webhook.
  - **Fixar numa versão**: o app fica nela até alguém trocar. Saiu uma versão mais nova → aviso de
    **divergência**.

A escolha é feita na tela que o motor entrega pronta. O app só cria a rota:

```tsx
// app/config/components/page.tsx
import { createVersionsPage } from "@poc/remote-next/versions";
export { versionsMetadata as metadata } from "@poc/remote-next/versions";
export default createVersionsPage({ host: "shell-home" });
```

O que a tela faz:

| Recurso | Como funciona |
|---|---|
| Acesso | `REMOTE_ADMIN_TOKEN` → cookie httpOnly (no `.env.example`: `dev-admin-token`). Sem token: aberta em dev, **desligada** em produção. |
| Lista | componentes que o app já renderizou + publicados que ele ainda não usa |
| Política | ◉ sempre a mais recente · ○ fixar na versão [▾] |
| Prévia | ao mudar o seletor, renderiza a versão escolhida com as props de `mfe.preview`, **antes de salvar** (ilha sem hidratar, sem contar uso) |
| Salvar | `registry.setPolicy` (valida no manifesto) → `updateTag("remote")` + `revalidatePath` → vale na hora |
| Divergência | "usa 1.2.0, já existe 2.0.0" + botão "Usar a 2.0.0". O Raio-X da página também mostra "existe 2.0.0". |

Onde a escolha fica: `VersionStore`, que é plugável. O padrão é um arquivo (`.remote/versions.json` no
app). Com várias instâncias do mesmo app, troque por um store compartilhado (Redis, banco, KV).

## 6. Segurança e isolamento

1. **Manifesto assinado** (Ed25519). O app só conhece a chave pública.
2. **Validade e anti-rollback**: `expiresAt` e recusa de manifesto mais antigo.
3. **SRI** em `server.cjs`, `client.mjs` e CSS, conferido antes de executar ou aplicar.
4. **Allowlist de origens** dos artefatos, no motor e no loader do browser.
5. **`vm` com require allowlist**: contexto vazio, sem `process`, `fetch` ou `eval`. Não é sandbox contra
   código malicioso: a confiança vem de 1–4.
6. **CSP do app**: scripts só `self` + `blob:`; `connect`, `style` e `img` só `self` + registry.
7. **Isolamento de CSS**: `@scope` "donut" por componente. O CSS de um não vaza para o app nem para outro
   componente. O wrapper `display: contents` com `data-remote-root` é a raiz do escopo.
8. **Webhook assinado** com a mesma chave; evento antigo ou repetido → 409.
9. **Props só JSON**: nada de funções ou segredos cruzando a fronteira. O código RSC roda do lado do registry.

Próximos passos:
- render em `worker_threads` (timeout real e isolamento de memória);
- autenticação servidor→servidor no endpoint RSC;
- assinatura do stream Flight;
- store de versões compartilhado com histórico de quem trocou o quê.

## 7. Estrutura de um componente

Cada componente é um pacote com camadas por dentro, na mesma seta de dependência usada nos apps
multiplataforma: `contracts ← core ← sdk ← view ← composição`. **Visual e regra são versionados
juntos**: a `2.1.0` do registry tem exatamente a view e a regra da `2.1.0` do pacote.

```
teams/produto/components/product-card/                 @produto/product-card · version 2.1.0 (uma só)
  src/
    contracts.ts   só tipos: props, inputs, eventos
    core/          regra pura (sem React, sem window, sem cookie) + textos de tela + testes
    sdk/           portas e adaptadores (ex.: CartStore com cookie) — só quando há I/O
    view/          visual + mecânica (seletor de quantidade, animação); recebe tudo por props
    index.tsx      composição publicada no registry: view + core + sdk + raiz data-remote-root
  package.json → exports: "." · "./view" · "./core" · "./sdk" · "./contracts"
```

| Camada | Pode importar | Não pode |
|---|---|---|
| `contracts` | nada | código executável |
| `core` | `contracts`, `core` de outro componente | React, `window`, `document`, `fetch`, cookie |
| `sdk` | `contracts`, `core` | regra de negócio (ela fica no core) |
| `view` | `contracts`, textos do `core`, `@poc/ui` | regra, I/O, saber onde roda |
| composição (`index.tsx`) | tudo acima | — |

Camada vazia não existe: o `promo-banner` não tem regra, então não tem `core`.

### Quem é dono de quê

| Componente | Regra (core) | Portas (sdk) | Usa de outro componente |
|---|---|---|---|
| `cart-summary` | totais, frete grátis (R$ 299), frete fixo, limite por item, validação do carrinho | `CartStore` (cookie + evento; memória para teste), `parseCartCookie` | — (dono do domínio carrinho) |
| `product-card` | parcelamento (10x), quando mostrar "frete grátis" | — | regra de frete e `CartStore` do `cart-summary` |
| `cart-badge` | textos | — | contagem e `CartStore` do `cart-summary` |
| `product-shelf` | nível de estoque (até 3 = "últimas unidades") | `CatalogRepository` (API privada, só no registry) | o `product-card` publicado, como referência de cliente |
| `promo-banner` | — | — | — |

### Compartilhar entre times

- **Pelo registry (runtime):** `<RemoteSlot name="product-card">`. O time recebe a composição pronta na versão
  escolhida na tela.
- **Pelo pacote (build):** outro time importa `@produto/product-card/core` e `/view` **na mesma versão** e monta a
  composição no contexto dele (com a porta dele, por exemplo um `CartStore` que fala com uma API).
- **Regra compartilhada tem dono.** O frete grátis é do `cart-summary`; o `product-card` importa numa versão fixa.
  Como a regra entra no bundle, o registry grava no manifesto o que cada versão embute
  (`"embeds": { "cart-summary": "1.3.0" }`) e a tela de versões mostra "regra de cart-summary@1.3.0".
- Os apps também usam a regra do dono: o `getCart()` de cada app lê o cookie com o `parseCartCookie` do
  `cart-summary` (antes isso morava no motor, que não deve ter regra de negócio).

Testes da regra: `pnpm test` (node:test, sem mock — a regra é pura e a porta tem adaptador em memória).

## 8. Componente dentro de componente e dados compartilhados

### Pré-declaração

Cada componente declara no `mfe` do `package.json` os dados que consome e oferece. **Quais componentes ele
renderiza (`uses`) não se declara: a publicação detecta.** O registry publica tudo no manifesto assinado e confere
antes de aceitar a versão.

```jsonc
// teams/produto/components/recommendations/package.json (time Vitrine)
"mfe": {
  "kind": "island", "hydrate": "visible",
  "requires": { "catalog.recommendations": { "version": 1, "params": ["limit"] } } // dado de outro time
}
// teams/produto/components/product-shelf/package.json (time de catálogo, dono do dado)
"mfe": {
  "kind": "rsc",
  "provides": { "catalog.recommendations": { "version": 1, "loader": "dist/loaders/recommendations.js" } }
}
// no manifesto, a publicação gera: recommendations → "uses": { "product-card": "^2" } (achou <Remote name="product-card">)
//                                  product-shelf   → "uses": { "product-card": "^2" } (referência de cliente do RSC)
```

**Detecção automática do `uses`.** O `team-publish` lê o JS que entrou nos bundles daquela versão (web, RSC e
nativo) e acha cada `<Remote name="...">` de `@poc/remote-api`, mais as referências de cliente de um RSC. A faixa
é a major atual do filho (`product-card` 2.4.0 → `^2`). `mfe.uses` no `package.json` fica opcional: só para outra
faixa ou para um nome dinâmico (`name={x}`), caso em que a publicação para e pede a declaração. No app mobile,
o `<Remote>` também registra sozinho onde o próprio app o monta (ex.: cabeçalho, com `place`). Assim a aba
Versões (mobile) mostra onde cada componente é usado sem nenhum mapeamento manual.

### Componente dentro de componente: `<Remote>`

```tsx
import { Remote } from "@poc/remote-api";   // shared scope: o app entrega a implementação
<Remote name="product-card" props={{ id, name, price }} fallback={...} />
```

- **Quem escolhe a versão do filho é o app** (tela de versões). `uses` (detectado) só registra a faixa aceita;
  fora dela, a tela avisa "filho fora da faixa".
- **O filho não entra no bundle do pai.** O registry recusa um componente que embute a composição de outro
  (`"."`): componente pronto só por `<Remote>`. Embutir vale para `core`, `sdk` e `view`.
- **Baixado uma vez:** o filho é o mesmo artefato (hash) que o resto da página usa.
- **Sem cascata:** por estar no `uses` do manifesto, o motor pré-compila os filhos (SSR da ilha é síncrono) e o browser os
  baixa junto com o pai, antes de hidratar.
- Nos três tipos:
  - **island:** SSR com os filhos pré-compilados; hidratação com os filhos pré-carregados; o filho hidrata
    junto com o pai.
  - **client:** o filho entra na árvore React do app.
  - **rsc:** referência de cliente; precisa estar em `uses`.

### Dependência circular (A tem B e B tem A)

| Trava | Quando | O que faz |
|---|---|---|
| Registry | ao publicar | grafo de `uses` + referências de RSC somando **todas** as versões (o app pode misturá-las); ciclo → **recusa a publicação** com o caminho (`product-card → recommendations → product-card`) |
| Motor | ao renderizar | cada `<Remote>` conhece a cadeia de ancestrais; nome repetido ou mais de 5 níveis → fallback, e o Raio-X marca `ciclo: a → b → a` (mesma regra no servidor e no browser) |
| Tela de versões | ao fixar versões | mostra "Ciclo" se a combinação de versões fixadas do app formar um |

### Dados compartilhados entre times (pelo servidor)

- O **time dono do dado** oferece um contrato versionado (`catalog.recommendations@1`) com um **loader** no
  pacote dele. O registry compila o loader e o executa no servidor dele
  (`POST :4001/t/<time>/data/<contrato>/<versão>-<hash>`, repassado ao servidor do time), com os segredos do dono: o token do catálogo e o estoque cru
  nunca saem de lá.
- A **regra é do dono** (`recommend` no `core` do `product-shelf`, com testes). Quem consome só lê o contrato
  (tipos em `@produto/product-shelf/contracts`).
- Quem consome declara `requires`. O motor busca **uma vez por requisição** (`cache` do React: três componentes
  pedindo o mesmo contrato com os mesmos params = uma chamada) e entrega na prop `data`.
- **Versão em conjunto:** o loader que roda é o da versão do componente dono que o app escolheu. Mudança
  incompatível no dado = `@2`, e as duas podem conviver.
- No browser, o dado chega serializado junto com o HTML. Para estado vivo entre componentes da página, o
  padrão é o do carrinho: uma porta (`CartStore`) com assinatura de mudanças.

## 9. Times: apps, componentes e donos

Cada time tem os seus micro front-ends e publica componentes que outros times usam, como uma vitrine pública
daquele time. Fora dos times ficam o SDK (motor do runtime) e a plataforma (registry, design system, fundação).

| Time | Micro front-end | Componentes que publica | É dono de |
|---|---|---|---|
| **produto** | `shell-home` (Home, Laboratório) | `product-card`, `product-shelf`, `recommendations` | contratos `catalog.*` (ex.: `catalog.recommendations@1`) |
| **checkout** | `shell-checkout` (Checkout) | `cart-summary`, `cart-badge` (minicart) | contratos `cart.*`, evento `cart.change` |
| **marketing** | — | `promo-banner` | — |
| **pedidos** (novo, fora do cadastro) | `shell-pedidos` (Meus pedidos) | `order-tracker`, `buy-again` | contratos `orders.*` (`orders.tracking@1`, `orders.history@1`) |

Uso entre times (todo em runtime, cada app escolhe a versão na tela dele):
- o **Checkout** mostra "Recomendados para você": componente, regra e dados do **time de produto**;
- a **Home** (app de produto) mostra o **minicart** do time de checkout e o **banner** do marketing;
- o `product-card` (produto) grava no carrinho pela porta `CartStore` do time de checkout e dispara `cart.change`, evento
  que é do checkout.

`teams/<time>/team.json`:

```json
{ "name": "checkout", "contracts": ["cart"], "events": ["cart.change"] }
```

O registry confere, a cada publicação:

| Regra | Exemplo de recusa |
|---|---|
| pacote no escopo do time da pasta | `@produto/x` fora de `teams/produto` |
| dono do nome | `o componente "promo-banner" pertence ao time marketing; o time produto não pode publicá-lo` |
| dono do contrato | `@produto/product-shelf oferece cart.recommendations, mas o prefixo "cart" não é do time produto` |
| evento com dono | `@produto/product-card usa o evento "produto.viu-card", que nenhum time define` |
| ciclo no grafo de todos os times | `product-card → recommendations → product-card` |

Publicação por time (o que o CI de cada repositório faria): `pnpm --filter component-registry publish:team checkout`.
O manifesto registra `owner` em cada componente e `teams` com o que é de cada time; o Raio-X e a tela de versões mostram o time.

## 10. Hub: os times publicam no próprio ambiente

Com muitos times, um registry central que **recebe** publicação vira gargalo organizacional: ele compila código
de todo mundo, precisa de escrita de todos e, se a pipeline dele cai, ninguém publica. O `platform/registry`
virou um **hub** que **puxa**:

```
time produto (ambiente dele)      time checkout (ambiente dele)      time marketing
 CI: team:publish → assina com      CI: team:publish → assina com      ...
     a chave DO TIME → grava            a chave DO TIME → grava
 :4011 manifest · /c/* · RSC · data  :4021 manifest · /c/* · RSC        :4031
        │ "publiquei" (assinado)            │
        └───────────────┬───────────────────┘
                  HUB :4001  (cadastro único em hub/teams.json)
   puxa (aviso + polling ETag) → confere assinatura do time e regras globais
   → manifesto GLOBAL assinado com a chave do hub → webhook aos apps
   artefatos: cache imutável no hub · RSC/loaders: repassados ao servidor do time
                        ▲
         apps: uma URL e uma chave (as do hub) — nada mudou para eles
```

| Etapa | Quem | O que acontece |
|---|---|---|
| Cadastro (uma vez) | plataforma | `hub:register <time>`: URL do ambiente, chave **pública** do time, contratos e eventos dele |
| Validar antes do deploy | CI do time | `POST /validate` com o manifesto candidato assinado: imutabilidade, dono do nome, contrato, evento, faixas, ciclo no grafo de **todos** os times. Recusou → a pipeline para |
| Publicar | CI do time | grava manifesto (assinado com a chave do time), artefatos, RSC e loaders **no ambiente do time** |
| Avisar | CI do time | `POST /hooks/published` (assinado); o hub puxa na hora. Polling a cada `HUB_POLL_MS` cobre aviso perdido |
| Aceitar | hub | confere de novo (defesa), guarda o último manifesto aceito do time (sobrevive a reinício e a time fora do ar), assina o global e avisa os apps |

Garantias:
- o hub só aceita o que a **chave do time** assinou, e só artefatos dentro da **origem cadastrada** do time;
- versão recusada não entra: o hub continua servindo a última aceita daquele time;
- artefato já visto continua servido pelo cache do hub, mesmo com o ambiente do time fora do ar (RSC e loaders
  dependem do time estar no ar);
- aviso com assinatura falsa → 401; time não cadastrado → 404.

Na POC cada "ambiente de time" é um processo (`team-server --team <time>`) servindo `storage/teams/<time>`; na
empresa é a CDN e o serviço de cada time. Testado: `recommendations` 1.1.0 publicado pelo time de produto chegou à
Home e ao Checkout sem deploy dos apps; `product-card` com ciclo foi recusado no `/validate`, antes do deploy.

### Time novo: o fluxo de entrar no ecossistema

O time **pedidos** mostra o caminho de um time que chega: ele já tem micro front-end e componentes publicados no
próprio ambiente (`:4041`), mas fica **fora do cadastro** até a plataforma cadastrá-lo. Antes do cadastro, o app
Meus pedidos mostra os componentes dos outros times e cai no fallback nos dele; o CI do time avisa que publicou
sem cadastro. Depois de `hub:register pedidos`, o hub relê o cadastro (sem reiniciar), puxa, valida, assina o
manifesto global e avisa os três apps: um reload e os componentes aparecem. Roteiro passo a passo em
[`teams/pedidos/README.md`](../teams/pedidos/README.md).

## 11. Dados por API (mock): SSR e browser

`platform/mock-api` (`:4500`) faz o papel dos backends dos times na POC:

| Rota | Dado | Estado |
|---|---|---|
| `GET /catalog/products?category=` | catálogo (time produto) | JSON fixo (`data/catalog.json`) |
| `GET /orders/latest` · `GET /orders/history` | pedidos (time pedidos) | JSON fixo, datas relativas a agora |
| `GET` · `PUT` · `DELETE /cart` | carrinho (time checkout) | **em memória por sessão** (cookie `mfe_session`), enquanto a API roda |

Os componentes não sabem que existe uma API: falam com **portas**. A composição escolhe o adaptador.

```
cart-summary/sdk:  CartStore (porta, assíncrona)
                     ├─ createApiCartStore({ baseUrl })   browser: GET/PUT /cart com credentials "include"
                     ├─ fetchServerCart({ baseUrl, session }) SSR do app: repassa a sessão (header x-mfe-session)
                     ├─ createCookieCartStore()            o adaptador antigo (cookie)
                     └─ createMemoryCartStore()            testes
product-shelf/sdk: CatalogRepository → HttpCatalogRepository   (servidor do time de produto)
order-tracker/sdk: OrdersRepository  → HttpOrdersRepository    (servidor do time de pedidos)
```

Uma visita, como aparece no log da API:

1. `GET catálogo ... (servidor)`: a vitrine RSC e o loader de recomendações, no ambiente do time de produto.
2. `GET carrinho (servidor)`: o **SSR** do app (`getCart`) busca na API com a sessão do usuário; o HTML já sai com os
   itens e o contador certos.
3. `GET carrinho (browser)`: o componente confirma no cliente e assina mudanças.
4. `PUT carrinho (browser)`: "Adicionar" no card ou mudar a quantidade no resumo. A regra (`addItem`, `setQuantity`)
   roda no componente; a API valida com a mesma regra e guarda.
5. Recarregar: o SSR traz o estado novo.

Detalhes:
- A URL da API chega aos componentes como a das fotos: o registry injeta `__MFE_API_URL__` no bundle na publicação
  (`apiUrl()` em `@poc/commerce`). Os apps usam `REMOTE_API_URL` (SSR e CSP `connect-src`).
- Na primeira leitura, um carrinho que só existia no cookie é migrado para a API. O adaptador da API espelha o
  carrinho no cookie `mfe_cart`, para versões antigas fixadas em algum app (ex.: o minicart 1.3.0 no Checkout)
  continuarem vendo o mesmo carrinho.
- Em produção, a API ficaria atrás do domínio dos apps (BFF ou gateway), e a sessão seria a do login.

## 12. App mobile: um app na loja, cada time entrega o dele

O app mobile (`teams/produto/apps/shell-mobile`, Expo) é **um só** na loja, mas funciona como um shell fino.
Ele tem as abas, o motor nativo e o design system. As telas e os componentes chegam do hub em runtime, publicados
por cada time no próprio ambiente, com a mesma assinatura e o mesmo SRI da web.

| | Web | App mobile |
|---|---|---|
| Distribuição | um app Next por time (zona) | um app na loja (o shell) |
| O que é de cada time | o app dele + os componentes | as **telas** (`mfe.screen`) e os componentes, por OTA |
| Artefato | `.server.cjs`, `.client.mjs`, `.css` | `.native.js` (CommonJS, Hermes), na mesma versão |
| Camadas | contracts · core · sdk · view | as mesmas; muda só a view (`*.native.tsx`) |
| Design system | `@poc/ui` (shadcn) | `@poc/ui-native`; os dois leem `@poc/tokens` |

- **Telas por time.** Um pacote com `mfe.screen: { path, title, order }` e `mfe.platforms: ["native"]` vira uma
  aba do app (`home-screen` do time produto, `cart-screen` do time checkout). O hub exige que os filhos de uma tela
  nativa tenham `.native.js`. O motor web ignora esses pacotes.
- **Motor nativo** (`sdk/remote-native`). Ele abre com o último manifesto verificado do disco e pergunta ao hub a
  cada 5 s. Confere a assinatura (Ed25519) e o SRI em JS puro, guarda os bundles no aparelho e executa com o shared
  scope do app. `<Remote>` aninhado e dados de outros times (`requires`) funcionam como na web.
- **Time novo.** O time pedidos publica `orders-screen` ("Pedidos"), `order-tracker` e `buy-again` no próprio
  ambiente antes de entrar no hub. `pnpm hub:add pedidos` faz a aba aparecer no app aberto, sem loja.
- **Limite.** Só JavaScript vem por OTA: um módulo nativo novo exige um app novo na loja.

### OTA de um componente: o mesmo fluxo da web

1. O time muda a view (`*.native.tsx`, e a web se quiser) e sobe a versão (`2.4.0 → 2.5.0`).
2. Ele publica no próprio ambiente: saem os artefatos da web e o `.native.js` da 2.5.0. A 2.4.0 continua lá.
3. O hub puxa, valida e assina o manifesto global.
4. A web revalida pelo webhook. O app vê a versão nova na próxima verificação, baixa o `.native.js`, confere o SRI
   e troca na tela ("Atualização OTA aplicada"). Fixar ou voltar a versão: aba **Versões** do app.

**Prévia antes de usar.** Na aba Versões, tocar numa versão renderiza a prévia dela (`<Remote version>`, com os props de
exemplo do time em `mfe.preview`) sem mudar o que o app usa. "Usar esta versão" fixa a versão no aparelho, ou volta a
seguir a mais nova, e a tela troca na hora.

