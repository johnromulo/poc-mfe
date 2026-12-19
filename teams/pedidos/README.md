# Time pedidos (pós-venda)

Time **novo** no ecossistema: já tem o micro front-end **Meus pedidos** (`apps/shell-pedidos`, em `/pedidos`) e
dois componentes prontos, publicados no **ambiente do próprio time** (`:4041`). Ele está **de propósito fora
do cadastro do hub**: os apps ainda não enxergam os componentes dele.

| Peça | O que é |
|---|---|
| `apps/shell-pedidos` | micro front-end Next 16 (`:3002`, basePath `/pedidos`; a Home faz rewrite de `/pedidos`) |
| `components/order-tracker` | rastreio do pedido (island sem JS). **Dono do dado de pedidos**: oferece `orders.tracking@1` e `orders.history@1` |
| `components/buy-again` | "Compre de novo": `orders.history@1` + o `product-card` do **time de produto** por `<Remote>` |
| `team.json` | o que é do time: contratos `orders.*` |
| `.env.example` | chave do time (dev) e a URL do ambiente dele (`:4041`) |

A página **Meus pedidos** usa componentes de três times: os dois do próprio time, o minicart do **checkout** no
cabeçalho e as recomendações do **produto**.

## Roteiro da apresentação: "criamos um micro front-end novo"

Antes: `pnpm start:all` (sobe tudo, inclusive o ambiente e o app deste time, e mostra o cadastro do hub com
`✗ pedidos fora do cadastro`).


1. **Mostrar o app sem o cadastro.** Abra <http://localhost:3000/pedidos>: o minicart (checkout) e as recomendações
   (produto) aparecem; o rastreio e o "compre de novo" caem no fallback ("não está no hub").
   - `pnpm hub:list` → `✗ pedidos fora do cadastro`.
2. **Mostrar que o time já publicou no ambiente dele:**
   `pnpm --filter component-registry team:publish pedidos` → o CI do time avisa
   *"time ainda NÃO cadastrado no hub: publicado no ambiente do time, mas os apps só veem depois do cadastro"*.
3. **Cadastrar o time (uma vez só):**
   ```bash
   pnpm hub:add pedidos
   ```
   O terminal do `start:all` mostra o hub cadastrando o time e reimprime o cadastro com `✓ pedidos`.
   O hub lê o cadastro em até 2 s (sem reiniciar), puxa o manifesto do time, confere a assinatura e as regras,
   assina o manifesto global e avisa os três apps.
4. **Recarregar** <http://localhost:3000/pedidos>: aparecem o rastreio e o "compre de novo" (com os cards do time de
   produto dentro). O Raio-X (tecla `X`) mostra o time dono de cada fronteira.
5. **Ativar/escolher versões** em <http://localhost:3000/pedidos/config/components>: os componentes do time novo
   aparecem no catálogo, com prévia, e o app escolhe a versão de cada um.

Para voltar ao estado inicial: `pnpm hub:remove pedidos` (o hub tira os componentes do manifesto global sozinho).

### O cadastro que o passo 3 cria (fica fora do repositório até a apresentação)

```jsonc
// platform/registry/hub/teams.json
"pedidos": {
  "name": "pedidos",
  "description": "Time de pedidos (pós-venda): rastreio, histórico e compre de novo. Dono do micro front-end Meus pedidos.",
  "manifestUrl": "http://localhost:4041/manifest.json",
  "origin": "http://localhost:4041",
  "publicKey": "MCowBQYDK2VwAyEAK3Hy+K8Mtx1QJF8m2oHrHJM2NiDhJs/e4qkdrZEy9YU",
  "contracts": ["orders"],
  "events": [],
  "registeredAt": <data do cadastro>
}
```
