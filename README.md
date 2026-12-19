# MFE runtime POC — componentes distribuídos em runtime (SSR + CSR) com Next.js

Micro front-ends de página (Next, estilo *multi-zones*) consumindo **componentes compartilhados
publicados em runtime** por um registry separado. Publicar um componente novo (código **e** CSS)
**não exige rebuild nem deploy dos micro front-ends**.

A loja de demonstração é a **Vitrine Viva**, com design feito pelo método
[Huashu Design](https://github.com/alchaincyf/huashu-design) (ver [Design](#design)).

## Monorepo (pnpm + Turborepo)

```
apps/
  component-registry/   # time dono dos componentes: descobre remotes/, compila, assina, serve (:4001) e roda RSC (:4002)
    media/              # fotos do catálogo, servidas pela CDN do registry (/media)
  shell-home/           # micro front-end Next 16: Home e Laboratório, zona raiz (:3000)
  shell-checkout/       # micro front-end Next 16: Checkout, basePath /checkout (:3001)
remotes/                # MICROCOMPONENTES: um pacote por componente, publicados em runtime (fora do build dos apps)
  promo-banner/         # island, sem hidratação (0 KB de JS)
  product-card/         # island, hidrata ao ficar visível (também usado como client e dentro do RSC)
  cart-badge/           # island, hidrata em idle
  cart-summary/         # island, hidrata na hora (checkout)
  product-shelf/        # rsc: Server Component executado no registry
packages/
  remote-runtime/       # o motor, agnóstico de framework: loader SSR (Node) + loader client
  remote-next/          # integração Next: <RemoteComponent>, <CachedRemoteComponent>, RemoteClient, webhook, config
  commerce/             # domínio compartilhado pelos remotes: carrinho em cookie, eventos, preço, URL das fotos
  vitrine-ui/           # design system do HOST: tokens --vv-*, cabeçalho, fontes e o Raio-X
design/                 # entregáveis do Huashu: spec, 6 direções, 3 rascunhos, direção aprovada, créditos das fotos
```

Cada pacote em `remotes/` declara no `package.json` como é publicado:

```jsonc
{
  "name": "@remotes/product-card",
  "version": "1.3.0",           // vira a versão no manifesto assinado
  "main": "src/index.tsx",
  "style": "src/styles.css",    // CSS publicado como artefato próprio (hash + SRI)
  "mfe": { "kind": "island", "hydrate": "visible" }
}
```

Os apps **não** dependem de `remotes/`: só o registry os lê. Criar um componente novo = criar um
pacote em `remotes/` com o campo `mfe`.

## Os 3 tipos de componente remoto

Veja os três lado a lado em http://localhost:3000/lab.

| Tipo | Onde executa | Como chega ao host | JS no cliente | Pode | Não pode |
|---|---|---|---|---|---|
| **`island`** | Node do host (`vm`) + browser | HTML (`renderToString`) + root React separado | bundle do componente | hooks, qualquer React 19 | contexts do host, async/dados no servidor |
| **`client`** | SSR do host + browser | referência de cliente na **árvore do host** (`React.use()` carrega o bundle) | bundle do componente | hooks, contexts do host, transições, Suspense | buscar dados no servidor |
| **`rsc`** | **servidor RSC do registry** | payload **Flight** em streaming, deserializado e embutido na árvore RSC do host | zero (só os `"use client"` que ele usar) | `async`, dados privados, `<Suspense>` com streaming, usar componentes `"use client"` publicados | hooks (é Server Component) |

```tsx
<RemoteComponent name="product-card" mode="island" props={p} />     // 1
<RemoteComponent name="product-card" mode="client" props={p} />     // 2
<RemoteComponent name="product-shelf" props={{ category: "treino" }} />  // 3 (kind "rsc" no manifesto)
<CachedRemoteComponent name="product-shelf" props={...} />          // 3 + `use cache` (Next 16)
```

### Como o RSC remoto funciona

```
registry (:4002, node --conditions=react-server)          host Next (RSC)                         browser
ProductShelf.tsx (async, <Suspense>)                       <RemoteComponent name="product-shelf">
  import ProductCard  ── "use client" ──► registerClientReference("product-card")
renderToPipeableStream ── Flight ──────► POST /rsc/product-shelf/<versão>
  0: casca + fallback  (+44ms)            createFromReadableStream (instância PRIVADA do
  3: I["product-card"] (+944ms)             react-server-dom-webpack, compilada com nosso
                                            __webpack_require__ → só resolve o que está no
                                            manifesto assinado)
                                          "product-card" → <RemoteClient remote={artefato+SRI}> ──► SSR + hidrata via use()
                                          <Suspense> remoto vira boundary de streaming do host
```

- O build do registry troca todo import de arquivo `"use client"` por `registerClientReference(id)`;
  o id é o nome no manifesto. O host monta o `moduleMap` a partir do manifesto **assinado** — um payload
  Flight não consegue apontar para nenhum módulo fora dele (nem para módulos do próprio host).
- `serverModuleMap: null` → Server Actions vindas do payload remoto são recusadas.
- Dados privados ficam no registry: o token e o estoque cru do catálogo nunca aparecem no HTML do host
  (verificado).
- A URL do RSC no manifesto fixa o **hash do código** (`/rsc/product-shelf/1.5.0-<hash>`).

### Recursos do Next 16 em uso

- **App Router + Server Components + `<Suspense>` streaming** em todos os tipos.
- **Cache Components** (`cacheComponents` + `partialPrefetching`) na Home: `CachedRemoteComponent`
  usa `'use cache'` + `cacheLife` + `cacheTag("remote:<nome>")`. Componentes remotos estáveis entram
  na casca estática (PPR); o que depende da request (`cookies()`, `connection()`) faz streaming.
- **Invalidação por publicação**: ao publicar, o registry faz POST assinado (Ed25519) em
  `/api/remote-revalidate`; o host verifica a assinatura, rejeita replay e roda
  `revalidateTag("remote:<nome>", { expire: 0 })` só nos componentes que mudaram.
- O checkout **não** liga Cache Components — cada micro front-end escolhe. Por isso `'use cache'` fica
  num entrypoint separado (`@poc/remote-next/cached`).

Um micro front-end novo precisa só de:

```ts
// next.config.ts
export default withRemoteComponents({ basePath: "/minha-zona" });
// page.tsx
<RemoteComponent name="product-card" props={{ id, name, price }} fallback={<Skeleton />} />
```

## Design

Feito com o skill **huashu-design** (instalado por projeto em `.claude/skills/`, registrado em
`skills-lock.json`, mesmo padrão dos outros monorepos do time). O método obriga a mostrar 3 direções
antes de implementar:

1. `design/spec.md`: o que a página precisa comunicar (loja real + "o que veio em runtime").
2. `design/directions.md`: 6 direções; 3 viraram rascunhos navegáveis em `design/design-demos/`
   (capturas em `design-demos/shots/`, rodadas de polimento em `polish-log.md`).
3. `design/direction-approved.md`: a escolha (**Dir-1 · Sinal ao vivo**) e as premissas da implementação.

Na implementação:

- **Tokens são do host** (`packages/vitrine-ui/src/tokens.css`). O CSS de cada remote usa só classes
  `.vv-<componente>__*` e consome `var(--vv-*)`: o host muda a marca, o componente acompanha.
- **O estilo também é runtime**: o registry publica `styles.css` de cada remote como artefato imutável
  (`/c/<nome>/<versão>-<hash>.css`) com SRI no manifesto assinado. O host renderiza
  `<link rel="stylesheet" precedence="remote" integrity>`; o React 19 sobe para o `<head>`, deduplica e
  só revela o conteúdo depois que a folha carregou (sem FOUC, inclusive em streaming). Um RSC leva também
  o CSS dos componentes de cliente que ele referencia (`clientRefs`).
- **Fotos na CDN do registry** (`/media`); nos props vai só a chave (`image: "tenis-runner.jpg"`). A URL
  pública é injetada nos bundles no momento da publicação.
- **Fontes** (Bricolage Grotesque, Instrument Sans, JetBrains Mono) via `next/font`, self-hosted.
- **Raio-X** (botão no canto ou tecla **X**, ou `#xray` na URL): o host lê os atributos `data-remote-*`
  que o motor grava em cada fronteira e desenha nome@versão, tipo, estratégia de hidratação, tempo de
  render, status (`ssr → hydrated`, `streamed (Flight)`, `erro → fallback`) e a origem (`:4001`/`:4002`),
  com uma linha de sinal ligando cada componente ao servidor de onde veio.
- Fotos: Wikimedia Commons, autores e licenças em `design/assets/CREDITS.md`.

## Rodar

Requisitos: Node 24 (`.nvmrc`) e pnpm (`corepack enable`).

```bash
pnpm install
pnpm dev             # chaves, build, registry (:4001 CDN, :4002 RSC), home (:3000) e checkout (:3001)
pnpm typecheck       # tsc em todos os pacotes (Turborepo)
```

### Produção

O `next build` da Home **pré-renderiza** os componentes remotos cacheados (PPR), então o registry
precisa estar no ar durante o build:

```bash
pnpm start:registry      # terminal 1: build dos componentes + CDN (:4001) + RSC em production (:4002)
pnpm build               # terminal 2: chaves, componentes, next build das duas zonas
pnpm start:apps          # terminal 2: next start (:3000 e :3001)
```

Resultado do build: `/` e `/lab` saem como **Partial Prerender** (casca estática com os remotos
cacheados, revalidação de 1 min), o checkout como dinâmico. A vitrine RSC simula 900 ms de latência do
serviço de catálogo e chega em streaming depois da casca.

Abra http://localhost:3000 (Home) e http://localhost:3000/checkout (zona de Checkout, servida pela
Home via rewrite de multi-zones). Para ver o runtime (com `pnpm dev`): edite
`remotes/product-card/src/index.tsx` ou `remotes/product-card/src/styles.css` (o watcher republica)
e recarregue a página. O host pega a versão nova sem rebuild.

## Como funciona

```
 build (registry)                         request (host Next)                       browser
 ────────────────                         ───────────────────                       ───────
 Component.tsx                            <RemoteComponent name="product-card">
   ├─ esbuild → *.server.cjs  ──┐            1. manifesto (cache + stale-while-revalidate)
   └─ esbuild → *.client.mjs    │            2. verifica assinatura Ed25519 + validade
 manifest.json (assinado) ──────┤            3. baixa *.server.cjs, confere SRI sha384
   versão, url, integrity,      │            4. avalia em vm (require só react)          HTML pronto (sem CLS)
   hydrate, shared deps         │            5. renderToString → HTML ─────────────────► preload do *.client.mjs
                                │            6. <RemoteIsland> com props + artefato       fetch(integrity) → blob: import
                                └───── CDN: artefatos imutáveis (hash no nome)            hydrateRoot com o React do host
```

- **Shared scope (ideia do Module Federation)**: React não vai nos bundles remotos. No servidor o
  `require` do vm só entrega `react`/`react/jsx-runtime`; no cliente o host publica sua instância em
  `globalThis.__MFE_SHARED__`. O manifesto declara `shared: { react: "^19" }` e o host recusa se o
  major não bater (singleton + requiredVersion). Resultado: componentes de 1–2 KB.
- **Hidratação por estratégia** (declarada no registry): `false` (só SSR, 0 KB de JS — ex. banner),
  `"visible"` (IntersectionObserver), `"idle"` (requestIdleCallback), `"eager"`.
- **Comunicação entre componentes/MFEs**: estado do carrinho num cookie first-party (`mfe_cart`), que
  cada zona lê no SSR (`getCart()` valida o formato — é input do usuário) e passa como props iniciais;
  na mesma página os componentes se sincronizam pelo evento `mfe:cart:change`. Sem acoplamento de código.
- **Multi-zones**: a Home faz rewrite de `/checkout/*` para o app de checkout (`basePath: "/checkout"`).
  Navegar entre zonas é navegação "dura" (`<a>`, não `<Link>`). Em dev o HMR do checkout não passa
  pelo rewrite (websocket) — para editar o checkout com HMR, abra direto http://localhost:3001/checkout.
- **Falhas isoladas**: componente inexistente/registry fora → `fallback` do host; erro na hidratação →
  o HTML do SSR continua na tela.

## Performance

| Ponto | Estratégia |
|---|---|
| Manifesto | cache em memória, TTL 2s + stale-while-revalidate (request nunca espera o registry depois do 1º load), ETag/304 |
| Módulos | compilados uma vez por processo, cache por `integrity` (conteúdo imutável) |
| Artefatos | URL com hash → `Cache-Control: immutable` |
| Cliente | SSR (sem layout shift), `preload` do JS em paralelo ao HTML, dedupe por integrity (4 cards = 1 download), hidratação lazy |
| Medido na POC | ~2 ms de render server-side por componente (dev) |

## Segurança

1. **Manifesto assinado (Ed25519)** — o host só tem a chave pública; chave privada fica no CI/KMS.
2. **Validade + anti-rollback** — `expiresAt` e rejeição de manifesto com `issuedAt` mais antigo.
3. **SRI sha384** em todo artefato, no servidor (antes de avaliar) e no cliente (`fetch({ integrity })`).
4. **Allowlist de origens** dos artefatos (manifesto + loader client).
5. **vm com contexto mínimo** — sem `process`, `require` real, `fetch`, `eval`/`new Function`.
   ⚠️ `vm` *não* é sandbox contra código malicioso: a confiança vem de 1–3. Para isolar de verdade,
   renderizar em `worker_threads`/isolate (ver próximos passos).
6. **CSP** no host: scripts só `self` + `blob:`; `connect-src`, `style-src` e `img-src` só o registry
   além de `self`; fontes só `self`. CSS remoto também passa por SRI (`<link integrity>`).
7. Props serializáveis (JSON) — nada de funções/segredos cruzando a fronteira.

Testado: chave pública errada → `bad_signature`; artefato alterado na CDN → `integrity`.

## Armadilhas encontradas (e como foram resolvidas)

- **`fetch` do framework**: com Cache Components o Next deixa o `fetch` pendente durante o pré-render
  (para detectar dados dinâmicos). Uma revalidação do manifesto iniciada ali ficava presa e travava o
  motor. O motor agora faz o I/O de infraestrutura com `node:http` + timeout na revalidação.
- **Pacote de workspace é empacotado no SSR** (symlink, não `node_modules` real): `import` relativo
  dinâmico quebra. O código usa `process.getBuiltinModule()`, que bundlers não analisam.
- **Modo do React precisa casar**: servidor RSC do registry em `production` + host em dev → avisos de
  `key` (o payload de produção não carrega a validação de filhos estáticos). O `start` do registry roda
  o servidor RSC em `NODE_ENV=production` para casar com o host em produção.
- **Versões de React**: o Next 16.5 empacota `19.3.0-canary`; o motor (ilhas e deserializador Flight)
  usa `19.3.1` do `node_modules`. Funciona porque o formato dos elementos é o mesmo no React 19, mas em
  produção fixe as versões.
- **`fs.watch` sem eventos** em alguns ambientes (sandbox/containers): o watcher do registry faz
  polling de `mtime`, com builds serializados.

## Por que não `@module-federation/nextjs-mf`?

O plugin oficial de MF para Next está em modo manutenção e **não suporta App Router**; além disso MF
resolve o *client*, mas não entrega SSR em RSC. A POC pega o que o MF tem de melhor (shared scope
singleton, versão requerida, manifesto de remotes) e implementa um motor próprio para os dois lados.
Um próximo passo viável é usar `@module-federation/runtime` só no loader client (trocando
`loadClientComponent`) mantendo o mesmo manifesto e o SSR deste motor.

## Próximos passos

- Render server-side em `worker_threads` (timeout real de render, isolamento de crash/memória).
- Versionamento por *range* no host (`product-card@^1`) + canário/rollback por porcentagem no manifesto.
- Autenticação servidor→servidor no endpoint RSC (mTLS ou token assinado) e assinatura do stream Flight.
- `'use cache: remote'` (cache compartilhado entre instâncias) para as árvores RSC remotas.
- Fotos com nome por hash (hoje `/media` tem cache de 1 dia, não `immutable`) e variantes responsivas.
