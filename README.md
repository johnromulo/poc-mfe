# MFE runtime POC — componentes distribuídos em runtime (SSR + CSR) com Next.js

Micro front-ends de página (Next, estilo *multi-zones*) consumindo **componentes compartilhados
publicados em runtime** por um registry separado. Publicar um componente novo (código **e** CSS)
**não exige rebuild nem deploy dos micro front-ends**.

A loja de demonstração é a **Vitrine Viva**, com design feito pelo método
[Huashu Design](https://github.com/alchaincyf/huashu-design) e implementado com **shadcn/ui**
(Tailwind v4), tanto no host quanto nos microcomponentes remotos (ver [Design](#design)).

> **Arquitetura**: diagrama em [`docs/arquitetura.drawio`](docs/arquitetura.drawio) (15 páginas, do macro ao micro) e
> explicação em [`docs/arquitetura.md`](docs/arquitetura.md).

## Estrutura: times, plataforma e SDK

O repositório está dividido como a empresa funcionaria: **cada time** tem os seus micro front-ends (as
páginas) e publica componentes que outros times usam; fora dos times ficam o **SDK** (o motor do
runtime) e a **plataforma** (infraestrutura comum). Hoje tudo mora num monorepo (pnpm + Turborepo) só
para organizar a POC; cada pasta de time vira um repositório próprio, e nada depende do monorepo para
funcionar, porque a ligação é toda em runtime (URL do registry + chave pública).

```
sdk/                         MOTOR DO RUNTIME (lib; repositório próprio, npm interno)
  remote-runtime/            agnóstico de framework: manifesto, versões, SSR (vm), loader client, Flight, ciclos
  remote-next/               integração Next: <RemoteSlot>, webhook, config, tela /config/components
  remote-api/                o que um componente usa do motor: <Remote>, dados (o app fornece a implementação)
platform/                    INFRAESTRUTURA COMUM (de nenhum time de produto)
  registry/                  o HUB (:4001): cadastro dos times, sincronização, manifesto global, cache; e as
                             ferramentas que cada time roda (team-publish, team-server)
    hub/teams.json           cadastro dos times (feito uma vez: URL, chave pública, contratos, eventos)
    storage/                 estado (fora do git): teams/<time> (o "ambiente" de cada time na POC) e hub/
  ui/                        design system: shadcn/ui + tema "Sinal ao vivo", chrome dos apps e Raio-X
  commerce/                  fundação: moeda, URL das fotos e URL da API (sem regra de negócio)
  mock-api/                  API mock dos backends (:4500): catálogo e pedidos (JSON fixo), carrinho com estado em memória
teams/
  produto/                   TIME DE PRODUTO · team.json: contratos catalog.*
    apps/shell-home/         micro front-end da Home e do Laboratório (:3000, zona raiz)
    components/product-card/     card de produto (island)
    components/product-shelf/    vitrine RSC; dono do catálogo; oferece catalog.recommendations@1
    components/recommendations/  recomendações: product-card por <Remote> + dados do catálogo
  checkout/                  TIME DE CHECKOUT · team.json: contratos cart.*, evento cart.change
    apps/shell-checkout/     micro front-end do Checkout (:3001, /checkout)
    components/cart-summary/     resumo do carrinho; dono do domínio carrinho (regra + CartStore)
    components/cart-badge/       minicart do header (usado também no app de produto)
  marketing/                 TIME DE MARKETING · só publica componentes
    components/promo-banner/     banner (island sem JS)
  pedidos/                   TIME DE PEDIDOS (novo, FORA do cadastro do hub de propósito) · contratos orders.*
    apps/shell-pedidos/      micro front-end Meus pedidos (:3002, /pedidos)
    components/order-tracker/    rastreio; dono do dado de pedidos (orders.tracking@1, orders.history@1)
    components/buy-again/        compre de novo: histórico + product-card do produto por <Remote>
    README.md                roteiro da apresentação: cadastrar o time e ver os componentes aparecerem
design/  docs/               design (Huashu) e arquitetura (diagrama + texto)
```

### Regras entre times

- **Escopo npm = time.** `@produto/product-card` só pode morar em `teams/produto/`. O registry recusa
  pacote fora do escopo do time da pasta.
- **Dono do nome.** O primeiro time que publica um componente é o dono; outro time não publica por cima
  ("o componente promo-banner pertence ao time marketing").
- **Dono do contrato e do evento.** O `team.json` diz quais prefixos de contrato de dados (`catalog`) e quais
  eventos de página (`cart.change`) são do time. Só o dono oferece `catalog.*`; evento usado tem que ter dono.
- **Publicação por time**, como o CI de cada repositório faria:
  `pnpm --filter component-registry publish:team produto`. Ciclos e contratos são conferidos no grafo de
  **todos** os times (um ciclo pode atravessar três times).
- **Uso entre times** é runtime: o Checkout mostra as recomendações do time de produto; a Home mostra o
  minicart do time de checkout e o banner do marketing. Cada app escolhe a versão do componente do outro
  time na tela `/config/components`, e o Raio-X mostra o time dono de cada fronteira.

### Dados por API (mock): SSR e browser, atrás das portas

`platform/mock-api` (`:4500`) simula os backends dos times. Catálogo e pedidos vêm de JSON fixo (`data/`), e o
carrinho fica **em memória por sessão** enquanto a API roda (cookie `mfe_session`). Reiniciou, voltou ao início.

| Domínio | Quem chama | Onde | Porta → adaptador |
|---|---|---|---|
| carrinho (checkout) | o app, no **SSR** (`getCart` repassa a sessão) e os componentes, no **browser** (`fetch` com `credentials: "include"`) | servidor e browser | `CartStore` → `createApiCartStore` / `fetchServerCart` |
| catálogo (produto) | a vitrine RSC e o loader de recomendações | servidor (ambiente do time) | `CatalogRepository` → `HttpCatalogRepository` |
| pedidos (pedidos) | os loaders `orders.tracking@1` e `orders.history@1` | servidor (ambiente do time) | `OrdersRepository` → `HttpOrdersRepository` |

A regra continua no `core` (totais, frete, limites, validação). Só o adaptador mudou, e a própria API valida o
carrinho com a mesma regra (`sanitizeCart` do `cart-summary`). Versões antigas fixadas em algum app ainda leem
o cookie: o adaptador da API espelha o carrinho nele. Ver
[docs/arquitetura.md](docs/arquitetura.md#11-dados-por-api-mock-ssr-e-browser).

### O hub: os times publicam no próprio ambiente e o hub puxa

O `platform/registry` não recebe upload nem compila código de time. Ele é um **hub**:

1. **Cadastro uma vez só** (`pnpm --filter component-registry hub:register <time>`): URL do ambiente do time,
   chave **pública** do time, contratos e eventos dele → `hub/teams.json`. O hub relê o cadastro sozinho (em até
   2 s), sem reiniciar. Roteiro com um time novo: [`teams/pedidos/README.md`](teams/pedidos/README.md).
2. **O time publica no ambiente dele**, pela pipeline dele (`team:publish <time>`): compila, assina o manifesto do
   time com a **chave do time** e grava na CDN/servidor do time. Antes de gravar, pergunta ao hub
   (`POST /validate`): versão imutável, dono do nome, contrato e evento, faixas e **ciclo no grafo de todos os
   times**. Recusou → a pipeline para e nada é publicado.
3. **O time avisa** (`POST /hooks/published`, assinado) e **o hub puxa** o manifesto do time (também há polling com
   ETag, caso o aviso se perca). Confere a assinatura e as regras de novo, junta tudo no **manifesto global**,
   assina com a chave do hub e avisa os apps (webhook).
4. **Os apps não mudam**: uma URL e uma chave, as do hub. Os arquivos dos times saem do **cache do hub**
   (imutáveis); RSC e loaders de dados são **repassados ao servidor do time**, onde ficam os segredos dele.

`GET :4001/teams` mostra o estado de cada time (componentes aceitos, última sincronização, última recusa).
Ver [docs/arquitetura.md](docs/arquitetura.md#10-hub-os-times-publicam-no-próprio-ambiente).

Todo o código é TypeScript e vira JavaScript no build (`tsc` nas libs e no registry, esbuild nos
componentes, `next build` nos apps). As únicas exceções são os `postcss.config.mjs` dos apps, formato
que a integração do Tailwind com o Next espera.

Cada componente (em `teams/<time>/components/`) declara no `package.json` como é publicado:

```jsonc
{
  "name": "@produto/product-card",
  "version": "1.3.0",           // vira a versão no manifesto assinado
  "main": "src/index.tsx",
  "mfe": { "kind": "island", "hydrate": "visible" },
  "dependencies": { "@poc/ui": "workspace:*" }   // Button, Card, Badge... do shadcn
}
```

Por dentro, cada componente separa visual e regra em camadas, com **uma versão só para os dois**:
`contracts` (tipos) · `core` (regra pura + textos + testes) · `sdk` (portas, ex.: carrinho) · `view` (só visual
e mecânica) · `index.tsx` (a composição que o registry publica). Outro time pode importar `./core` e
`./view` na mesma versão e compor no contexto dele. Detalhes em
[docs/arquitetura.md](docs/arquitetura.md#7-estrutura-de-um-componente).

Um componente pode renderizar outro por `<Remote name="...">` e consumir dados de outro time
(`catalog.recommendations@1`, executado no servidor do dono), tudo pré-declarado no `mfe`
(`uses`, `requires`, `provides`). O registry recusa dependência circular. Ver
[docs/arquitetura.md](docs/arquitetura.md#8-componente-dentro-de-componente-e-dados-compartilhados).

Os apps usam os componentes em runtime (registry). Como pacote, só importam a regra do dono do domínio
quando precisam dela no servidor (ex.: `getCart()` com o `parseCartCookie` do `cart-summary`). Criar um
componente novo = criar um pacote em `teams/<time>/components/` com o escopo do time, o campo `mfe` e as
camadas que ele precisar.

## Os 3 tipos de componente remoto

Veja os três lado a lado em http://localhost:3000/lab.

| Tipo | Onde executa | Como chega ao host | JS no cliente | Pode | Não pode |
|---|---|---|---|---|---|
| **`island`** | Node do host (`vm`) + browser | HTML (`renderToString`) + root React separado | bundle do componente | hooks, qualquer React 19 | contexts do host, async/dados no servidor |
| **`client`** | SSR do host + browser | referência de cliente na **árvore do host** (`React.use()` carrega o bundle) | bundle do componente | hooks, contexts do host, transições, Suspense | buscar dados no servidor |
| **`rsc`** | **servidor do time dono** (via hub) | payload **Flight** em streaming, deserializado e embutido na árvore RSC do host | zero (só os `"use client"` que ele usar) | `async`, dados privados, `<Suspense>` com streaming, usar componentes `"use client"` publicados | hooks (é Server Component) |

```tsx
<RemoteComponent name="product-card" mode="island" props={p} />     // 1
<RemoteComponent name="product-card" mode="client" props={p} />     // 2
<RemoteComponent name="product-shelf" props={{ category: "treino" }} />  // 3 (kind "rsc" no manifesto)
<CachedRemoteComponent name="product-shelf" props={...} />          // 3 + `use cache` (Next 16)
```

### Como o RSC remoto funciona

```
ambiente do time (:40x1, react-server) ← hub (:4001)      host Next (RSC)                         browser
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
`skills-lock.json`; a pasta do skill fica fora do Git). O método obriga a mostrar 3 direções
antes de implementar:

1. `design/spec.md`: o que a página precisa comunicar (loja real + "o que veio em runtime").
2. `design/directions.md`: 6 direções; 3 viraram rascunhos navegáveis em `design/design-demos/`
   (capturas em `design-demos/shots/`, rodadas de polimento em `polish-log.md`).
3. `design/direction-approved.md`: a escolha (**Dir-1 · Sinal ao vivo**) e as premissas da implementação.

Na implementação, com **shadcn/ui** (estilo new-york, Tailwind v4, ícones lucide), em `platform/ui`.
Os componentes são os oficiais do shadcn; as personalizações da direção (botão em pílula, tamanhos com
44 px de área de toque, variantes `warning`/`muted` do Badge) estão comentadas no próprio arquivo.

- **O tema do shadcn é o contrato host ↔ remotos.** Só o host define os valores (`tokens.css`:
  `--background`, `--primary`, `--card`... com a paleta da Dir-1, mais `--stage`, `--faint`, `--warning`
  e `--signal`, o verde que significa "chegou em runtime"). `theme.css` só mapeia as variáveis para o Tailwind e é usado pelos dois lados.
- **Os remotes usam os componentes do shadcn** (`Button`, `Card`, `Badge`, `Skeleton`) e classes Tailwind.
- **O CSS de cada remote é gerado na publicação.** O registry roda o Tailwind só sobre os arquivos que
  entraram no bundle daquele componente (metafile do esbuild): sem preflight, só os utilitários usados
  (~2–3 KB gzip). Vira artefato imutável (`/c/<nome>/<versão>-<hash>.css`) com SRI no manifesto
  assinado. O host renderiza `<link rel="stylesheet" precedence="remote" integrity>`; o React 19 sobe para
  o `<head>`, deduplica e só revela o conteúdo depois que a folha carregou (sem FOUC, inclusive em
  streaming). Um RSC leva também o CSS dos componentes de cliente que referencia (`clientRefs`).
- **Isolamento de CSS com `@scope`.** Host e remotes usam os mesmos nomes de classe; sem isolamento, o
  `.grid-cols-2` de um remote carregado depois venceria o `xl:grid-cols-4` do host (aconteceu na
  migração). Cada remote embrulha a saída em `<div data-remote-root="<nome>" style="display:contents">`
  e o registry gera o CSS dentro de `@scope ([data-remote-root="<nome>"]) to ([data-remote-root])`:
  vale só dentro do componente, para na raiz de outro remote aninhado (o card dentro da vitrine RSC) e,
  pela proximidade de escopo, vence as regras globais do host nos próprios elementos.
- **Shared scope inclui a base do shadcn**: `clsx`, `tailwind-merge` e `class-variance-authority` vêm
  do host (singleton, como o React). O que sobra em cada bundle é o `Slot` do Radix, as variantes do
  componente e os ícones usados.
- **Fotos na CDN do registry** (`/media`); nos props vai só a chave (`image: "tenis-runner.jpg"`).
- **Fontes** (Bricolage Grotesque, Instrument Sans, JetBrains Mono) via `next/font`, self-hosted.
- **Raio-X** (botão no canto, tecla **X** ou `#xray` na URL): o host lê os atributos `data-remote-*`
  que o motor grava em cada fronteira e desenha nome@versão, tipo, estratégia de hidratação, tempo de
  render, status (`ssr → hydrated`, `streamed (Flight)`, `erro → fallback`) e a origem (o hub, `:4001`; o Raio-X mostra o time dono),
  com uma linha de sinal ligando cada componente ao servidor de onde veio.
- Fotos: Wikimedia Commons, autores e licenças em `design/assets/CREDITS.md`.

## App mobile (Expo / React Native)

**Um app na loja, e cada time entrega as telas e os componentes dele em runtime (OTA), pelo mesmo hub.**
O app (`teams/produto/apps/shell-mobile`) é só o host: cabeçalho, abas, o motor nativo e o design system.
O resto chega do hub, assinado, como na web.

```
time produto   ─┐  (ambiente do time: *.native.js com hash no nome)
time checkout  ─┼─► hub (valida, assina o manifesto global) ─► app (confere Ed25519 + SRI, cache local, executa)
time marketing ─┘                                              └─ abas = telas publicadas (mfe.screen)
```

- **Mesmas camadas, outra view.** `contracts`, `core` e `sdk` são os mesmos da web. Cada componente ganha só
  `index.native.tsx` (composição) e `view/*.native.tsx`. O build nativo resolve `./x.js` → `./x.native.js` quando
  o arquivo existe, como o Metro. Por isso o carrinho usa `sdk/cart-store.native.ts` (cookie de sessão do fetch
  nativo + canal em `globalThis` no lugar de `document.cookie`/`window` events) sem mudar quem o importa.
- **Publicação.** O `team-publish` gera também `<versão>-<hash>.native.js` (CommonJS, alvo Hermes) com SRI no
  manifesto (`native`). Ele recusa o bundle se puxar código só da web (DOM, shadcn, lucide). Versão imutável
  como as outras: o hub serve o arquivo pelo `/t/<time>/...`.
- **Telas por time.** Um pacote com `mfe.screen: { path, title, order }` e `mfe.platforms: ["native"]` é uma
  tela do app (`@produto/home-screen` → "Início", `@checkout/cart-screen` → "Carrinho"). O app monta as abas
  com as telas do manifesto. Um time publica uma tela nova e ela aparece sem passar pela loja. A web não vê esses
  pacotes (o motor web ignora o que não tem bundle web).
- **Time novo entra sem loja.** O time pedidos já tem a versão nativa (`order-tracker`, `buy-again` e a tela
  `orders-screen` → "Pedidos"), mas não está cadastrado no hub. Com o app aberto, `pnpm hub:add pedidos` faz a aba
  "Pedidos" aparecer sozinha (rastreio + compre de novo, com o product-card do time produto dentro).
  `pnpm hub:remove pedidos` a tira.
- **Motor nativo** (`sdk/remote-native`). Ele abre com o último manifesto verificado do disco (funciona offline)
  e pergunta ao hub a cada 5 s (ETag). Confere a assinatura Ed25519 e o SRI (sha384) em JS puro, guarda os bundles
  em `Documentos/mfe` e executa com o shared scope do app (`react`, `react-native`, `@poc/ui-native`, `@poc/tokens`,
  `@poc/remote-api`). Quando o hub publica uma versão nova de algo em uso, a tela troca sozinha e aparece o aviso
  "Atualização OTA aplicada". `<Remote>` dentro de um componente funciona como na web. Os dados de outros times
  (`requires`) vêm do loader do dono, via hub.
- **Design system único** (`platform/tokens`). Os tokens (cores, raio, fontes) estão em TypeScript. Na web, o build
  gera o `tokens.css` que o tema shadcn lê; no app, `@poc/ui-native` (`Card`, `Button`, `Badge`, `Txt`,
  `Skeleton`) lê o mesmo objeto. As fontes são as mesmas faces (`next/font` na web, `@expo-google-fonts` no app).
- **Aba Versões** (do próprio app, última aba): versão de cada componente/tela e o time dono. Tocar numa versão
  abre a **prévia** dela, renderizada com os props de exemplo do time (`mfe.preview`), sem mudar o que o app usa.
  "Usar esta versão" fixa a versão neste aparelho (ou volta a seguir a mais nova) e a tela troca na hora. Cada card
  lista **onde o componente é usado no app**: a tela e o caminho de `<Remote>` até ele (ex.: Início · home-screen ›
  recommendations › product-card) e o lugar do próprio app (cabeçalho). **Nada disso é mapeado à mão:** o `uses`
  de cada versão é detectado na publicação (os `<Remote name>` do código) e o `<Remote>` do app registra onde foi
  montado (`place`).
  Tocar na linha abre a tela. Tem também
  o Raio-X com `nome@versão` e origem (cache local × baixado do hub × chegou agora).

Rodar (com o `pnpm start:all` no ar, em outro terminal):

```bash
pnpm mobile        # Metro do Expo: i = simulador iOS, a = emulador Android, QR = Expo Go no celular
```

O `.env` do app (criado pelo bootstrap) aponta para o hub em `localhost:4001`. Para o emulador Android, use
`http://10.0.2.2:4001`. Num celular de verdade, use o IP do computador e publique os times com `HUB_URL` e
`MOCK_API_URL` nesse IP, porque fotos e API vão nos bundles.

Limites desta POC: só JavaScript vem por OTA. Um componente que precise de módulo nativo novo (câmera,
pagamento) exige um app novo na loja. Em produção, o manifesto teria a versão do runtime nativo e o hub
recusaria bundles incompatíveis. Os bundles rodam por `new Function` no Hermes. Para produção, o caminho é
pré-compilar em bytecode Hermes por plataforma (como faz o Re.Pack).

## Versões dos componentes

Cada componente publicado guarda **todas** as versões. Uma versão publicada é imutável: os arquivos
têm versão e hash no nome (`/c/promo-banner/1.3.0-<hash>.css`) e o registry **recusa** publicar de novo
a mesma versão com outro conteúdo (o erro diz qual artefato mudou e pede para subir a versão). Por isso
publicar a 1.3.0 não mexe em quem está na 1.2.0.

O manifesto assinado lista, por componente, `latest` e todas as `versions`. Cada micro front-end
escolhe a sua:

- **Sempre a mais recente** (padrão): versão nova entra sozinha, sem deploy (o webhook do registry
  invalida o cache).
- **Fixar numa versão**: o app fica nela até alguém trocar. Saiu uma versão mais nova → a tela e o
  Raio-X mostram a **divergência** ("usa 1.2.0, já existe 1.3.0").

A escolha é feita numa tela que o **motor** fornece. O app só cria a rota:

```tsx
// app/config/components/page.tsx
import { createVersionsPage } from "@poc/remote-next/versions";
export { versionsMetadata as metadata } from "@poc/remote-next/versions";
export default createVersionsPage({ host: "shell-home" });
```

- Home: http://localhost:3000/config/components · Checkout: http://localhost:3000/checkout/config/components
  (cada micro front-end tem as suas escolhas; link no rodapé).
- Lista os componentes que o app **já renderizou** (o motor registra o uso) e, à parte, os publicados que
  ele ainda não usa.
- **Prévia**: cada linha mostra o componente renderizado. Ao mudar o seletor (ou marcar "sempre a mais
  recente"), a prévia passa para a versão escolhida **antes de salvar**. As props de exemplo vêm do
  próprio componente (`mfe.preview` no `package.json`, publicadas no manifesto assinado):

  ```jsonc
  "mfe": { "kind": "island", "hydrate": "visible",
           "preview": { "props": { "name": "Tênis Runner", "price": 399.9, "image": "tenis-runner.jpg" }, "width": 300 } }
  ```

  Na prévia a ilha não hidrata (só HTML, sem efeitos como adicionar ao carrinho) e não conta como uso.
- **Modo de carregamento por uso**: cada `<RemoteSlot>` declara no código o seu (`load="cache"`
  `revalidate="hours"`, `load="streaming"`, `load="blocking"`); a tela define o **padrão do app** para os usos que
  não declaram e lista onde cada componente é usado e em que modo. Modos: streaming, cache sob demanda (ISR, apps com
  Cache Components) ou bloqueante (apps sem); os dois últimos funcionam sem JavaScript. Detalhes
  em [docs/arquitetura.md](docs/arquitetura.md#modo-de-carregamento-por-micro-front-end).
- **Esqueleto do próprio componente** no lugar dele enquanto chega em streaming (`mfe.skeleton`), guardado no
  projeto em `.remote/skeletons/`: reserva o espaço, sem CLS. Detalhes em
  [docs/arquitetura.md](docs/arquitetura.md#esqueleto-de-carregamento-do-próprio-componente-sem-cls).
- Trocar a versão vale na hora: a ação invalida o cache dos remotos (`updateTag("remote")`) e a página.
- Acesso: `REMOTE_ADMIN_TOKEN` no ambiente do app (no `.env.example`: `dev-admin-token`). Sem token, a
  tela fica aberta em dev e **desligada** em
  produção.
- Onde a escolha fica: `VersionStore` plugável do motor. O padrão é um arquivo (`.remote/versions.json`
  no app); com várias instâncias do mesmo app, use um store compartilhado (Redis, banco, KV).

Versões publicadas para a demonstração: `product-card` 1.4.0, 1.5.0 (parcelamento), 1.6.0 (selo de frete
grátis) e **2.0.0** (redesign: cartão claro e botão verde); `promo-banner` 1.2.0, 1.3.0 (ponto ao vivo) e
**2.0.0** (banner verde); `cart-badge` 1.3.0 e 1.4.0 (ícone da sacola no desktop).

Para publicar outra: mude algo em `teams/marketing/components/promo-banner`, suba a versão no `package.json` e rode
`node platform/registry/dist/publish.js` com o registry no ar. A Home passa para a nova; fixe a
anterior na tela e veja o aviso de divergência (também no Raio-X, tecla `X`).

## Rodar

### Tudo com um comando

Pré-requisitos: Node 24+ e pnpm (`corepack enable` instala a versão que o projeto fixa).
Funciona em macOS, Linux e Windows (PowerShell ou cmd): os scripts não usam comandos de shell Unix.

```bash
git clone https://github.com/johnromulo/poc-mfe.git && cd poc-mfe
pnpm bootstrap          # instala as libs do npm, cria os .env (valores de dev) e compila/publica os componentes
pnpm start:all          # produção: sobe TUDO (compila antes se ainda não houver build) e fica no terminal
```

| Comando | Modo | O que faz |
|---|---|---|
| `pnpm build:all` | produção | compila **tudo**: bibliotecas, componentes (publicando cada time), registry, API e os três apps (`next build`; sobe o hub só durante esse passo, porque a Home pré-renderiza com o manifesto) |
| `pnpm start:all` | produção | sobe o que já está compilado (`next start`); sem build ainda, compila antes. `--build` força recompilar |
| `pnpm dev:all` | desenvolvimento | `next dev` nos apps, `tsc --watch` nas bibliotecas e componentes, e **cada time republica sozinho** ao salvar um componente (o hub, em modo dev, aceita a mesma versão com outro conteúdo; em produção recusa) |

Os dois que sobem (`start:all` e `dev:all`) mostram o mesmo painel: a API mock, os ambientes de **todos** os times
(cadastrados ou não), o hub e os três micro front-ends, com a porta de cada um e o cadastro do hub. Ficam
acompanhando os eventos do hub e da API e **reimprimem o cadastro quando ele muda**. Ctrl+C derruba tudo; os logs
ficam em `.logs/<serviço>.log`.

**Histórico de versões.** As versões publicadas ficam em `platform/registry/storage/` (estado do servidor, fora do
git). Para um clone ter todas as versões de cada componente (não só a atual, que vem do código), o histórico fica
versionado em `platform/registry/seed/`: as versões **anteriores** à atual, com os arquivos delas, e o que o hub já
aceitou. O publish, o ambiente de cada time e o hub **mesclam** esse histórico sozinhos (entram as versões que faltam;
o que já existe não muda). Publicou versão nova e quer levar para o git: `pnpm versions:snapshot` e commite a pasta.

Quando recompilar em produção: mudou o SDK ou o código de um app → `pnpm build:all` (com o `start:all` parado).
Mudou só um componente → não precisa: publique a versão e os apps pegam sozinhos.

Em outro terminal:

```bash
pnpm hub:add pedidos       # cadastra o time no hub (os componentes dele aparecem nos apps)
pnpm hub:remove pedidos    # tira do cadastro (volta ao estado inicial)
pnpm hub:list              # quem está cadastrado e os componentes aceitos de cada time
pnpm mobile                # app mobile (Expo), ver "App mobile"
```

### Passo a passo (cada parte num terminal)


Requisitos: Node 24 (`.nvmrc`) e pnpm (`corepack enable`).

Cada app tem um `.env.example` **já preenchido com valores de desenvolvimento**. Basta renomear:

```bash
for d in platform/registry teams/produto/apps/shell-home teams/checkout/apps/shell-checkout; do cp $d/.env.example $d/.env; done
```

| Arquivo | O que tem |
|---|---|
| `platform/registry/.env` | `REGISTRY_PRIVATE_KEY` (assina o manifesto), URLs públicas, portas, webhooks |
| `apps/shell-*/.env` | URL do registry, `REMOTE_REGISTRY_PUBLIC_KEY` (par da chave acima), `REMOTE_ADMIN_TOKEN=dev-admin-token` |

> ⚠️ O par de chaves Ed25519 e o token desses arquivos são **de desenvolvimento e públicos** (estão no
> repositório). Servem só para a POC rodar sem configuração. Para produção: gere um par novo
> (`pnpm keys` sem `REGISTRY_PRIVATE_KEY` no ambiente gera um em `keys/`), guarde a chave privada num
> cofre (KMS / secret do CI) e use um token forte por micro front-end.

```bash
pnpm install
pnpm dev             # API mock (:4500), hub (:4001), ambientes dos times (:4011 produto, :4021 checkout, :4031 marketing, :4041 pedidos), apps (:3000 home, :3001 checkout, :3002 pedidos)
pnpm typecheck       # tsc em todos os pacotes (Turborepo)
```

### Produção

O `next build` da Home **pré-renderiza** os componentes remotos cacheados (PPR), então o registry
precisa estar no ar durante o build:

```bash
pnpm start:api           # terminal 0: API mock (:4500) — catálogo, pedidos e carrinho em memória
pnpm start:registry      # terminal 1: publicação de cada time + ambientes dos times (:4011/:4021/:4031/:4041) + hub (:4001)
pnpm build               # terminal 2: chaves, componentes, next build das três zonas
pnpm start:apps          # terminal 2: next start (:3000, :3001 e :3002)
```

Resultado do build: `/` e `/lab` saem como **Partial Prerender** (casca estática com os remotos
cacheados, revalidação de 1 min), o checkout como dinâmico. A vitrine RSC simula 900 ms de latência do
serviço de catálogo e chega em streaming depois da casca.

Abra http://localhost:3000 (Home) e http://localhost:3000/checkout (zona de Checkout, servida pela
Home via rewrite de multi-zones). Para ver o runtime (com `pnpm dev`): edite
`teams/produto/components/product-card/src/index.tsx` (uma classe Tailwind, um texto) e salve: o watcher republica
código e CSS, o webhook invalida o cache da Home e um reload mostra a versão nova, sem rebuild dos apps.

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

- **Shared scope (ideia do Module Federation)**: React e a base do shadcn (`clsx`, `tailwind-merge`,
  `class-variance-authority`) não vão nos bundles remotos. No servidor o `require` do vm só entrega esses
  módulos; no cliente o host publica as instâncias dele em `globalThis.__MFE_SHARED__`. O manifesto
  declara `shared` e o host recusa se o major do React não bater (singleton + requiredVersion).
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
- **Modo do React precisa casar**: servidor do time (RSC) em `production` + host em dev → avisos de
  `key` (o payload de produção não carrega a validação de filhos estáticos). O `start` do registry roda
  o servidor RSC em `NODE_ENV=production` para casar com o host em produção.
- **Versões de React**: o Next 16.5 empacota `19.3.0-canary`; o motor (ilhas e deserializador Flight)
  usa `19.3.1` do `node_modules`. Funciona porque o formato dos elementos é o mesmo no React 19, mas em
  produção fixe as versões.
- **Tailwind em micro front-ends**: classes iguais em folhas diferentes brigam pela ordem de carga
  (ver isolamento com `@scope` em [Design](#design)). E no `@scope` um seletor comum só alcança
  descendentes da raiz, daí o wrapper `display: contents`.
- **`platform: "neutral"` do esbuild** não lê `main`/`module`: dependências sem `exports` não resolvem
  no bundle de servidor; o build define `mainFields`.
- **CSS não determinístico**: o Tailwind também varre automaticamente a pasta do arquivo de entrada.
  Com as entradas de todos os componentes na mesma pasta, o CSS de um herdava classes dos outros e a
  mesma versão saía com hash diferente a cada publicação. Agora cada componente gera o CSS numa pasta
  limpa e com `@tailwind utilities source(none)` (só os `@source` explícitos).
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
- Política por *range* (`^1`: correções entram sozinhas, versão major não) além de "mais recente" e "fixa"; canário por porcentagem.
- Store de versões compartilhado (Redis/banco) e histórico de quem trocou o quê.
- Autenticação servidor→servidor no endpoint RSC (mTLS ou token assinado) e assinatura do stream Flight.
- `'use cache: remote'` (cache compartilhado entre instâncias) para as árvores RSC remotas.
- Fotos com nome por hash (hoje `/media` tem cache de 1 dia, não `immutable`) e variantes responsivas.
