
## dir-2

Galeria branca (Kenya Hara). Shots: `shots/dir-2-top.png`, `dir-2-full.png`, `dir-2-xray.png`, `dir-2-mobile.png`.

### Rodada 1: os 3 piores problemas
1. O banner ficava com 490px de altura, porque o `gap` do grid também abria espaço entre as linhas (título, fio, subtítulo). Com isso as fotos de produto caíam abaixo da dobra em 1440×900.
2. No Raio-X, o carimbo da prancha (fixo no canto inferior direito) cobria a legenda do 4º product-card, e a legenda do card passava da largura dele (o status com "+32 ms" deixava a linha comprida demais).
3. O lede do Laboratório dizia "ao lado de cada um", mas a ficha fica abaixo da peça.

Mudanças: `row-gap:0` e padding do banner de 112/96 para 88/80 (os nomes e os preços passam a aparecer acima da dobra). A legenda ganhou a linha própria `hidratou +N ms após o load`, o status ficou só `ssr → hydrated` e o recuo da linha de chamada caiu de 28 para 18px. O carimbo da prancha agora se ancora no vazio à direita do banner (vira fixo no canto quando o banner sai da tela). Texto corrigido para "abaixo de cada um". O frame das fotos nas fichas ficou 16:9 para diminuir a repetição dos três tênis.

### Rodada 2: os 3 piores problemas
1. Mobile: a media query sobrescrevia o padding lateral de `.host-wrap` no header, então a marca e a navegação encostavam na borda.
2. Mobile com Raio-X: a legenda do promo-banner ficava em cima da legenda do cart-badge.
3. A captura em 375 saía errada: o Chrome headless tem largura mínima de janela de 500px. A captura passou a ser feita por um iframe de 375px, recortado ao centro.

Mudanças: padding `8px 20px` no header mobile. `data-cap-small="low"` no banner leva a legenda dele para a base da caixa em telas pequenas. Novo fluxo de captura mobile (iframe). Checado por script: o +/− e o "Adicionar" atualizam o badge (2×3 + 1 = 4) e o toggle liga a camada com 6 legendas visíveis.

## dir-3

Dir-3 · Símbolo de encaixe. Screenshots: `shots/dir-3-top.png`, `dir-3-full.png`, `dir-3-xray.png`, `dir-3-mobile.png`.

### Rodada 1 (primeira captura)
1. **O hero ocupava a altura inteira da janela.** Com a janela de 1440×2600, `min-height: calc(100vh)` venceu o `max-height` e a página virou um único bloco laranja. Mudei para `min-height: min(calc(100vh - 74px), 780px)`.
2. **O símbolo não se lia como encaixe.** A peça estava pousada dentro do recorte, então o desenho virava "um quadrado branco com um retângulo preto". Agora a peça para 52 unidades acima do recorte: o vão laranja fica visível e a peça paira sobre ele. A animação de entrada traz a peça de fora do quadro até essa posição.
3. **Os cartões do Laboratório estavam altos demais** (foto 16:10 em colunas de 470px). Passei a moldura para 2:1, o que deixa os três tipos e a vitrine RSC mais próximos em uma tela de projetor.

### Rodada 2 (Raio-X e mobile)
1. **A etiqueta do cart-badge estava esmagada.** O wrapper inline de 26px limitava a largura (`max-width: 100%`) e o texto ficava ilegível sobre o cabeçalho. Agora o wrapper é `inline-block` e a etiqueta usa `width: max-content`, ancorada abaixo da barra do Raio-X, sobre a metade branca do hero.
2. **Etiquetas de 5 linhas cobriam o conteúdo dos containers largos** (o texto do fallback e o primeiro item da vitrine RSC). Containers com mais de 640px recebem uma etiqueta de uma linha (`.xr-tag--row`) sobre a borda superior. O status do fallback trocou o separador "·" por vírgula.
3. **No mobile, o cabeçalho encostava na borda e o botão Raio-X quebrava linha.** O padding do `host-wrap` era sobrescrito. Restaurei o padding de 20px e, abaixo de 420px, escondi os quadradinhos de cor do botão (a etiqueta "Raio-X" continua). O símbolo do hero ganhou margem para a peça não encostar no topo.

### Notas
- O Chrome headless não avança as transições CSS pelo `--virtual-time-budget`, então uma captura da carga normal sai no meio da entrada, com o texto do hero ainda invisível. Por isso `#xray` e `#still` pulam a entrada e mostram o estado final, já com os status `hydrated` e `mounted`. As capturas usaram `#still` e `#xray`.
- O headless também não renderiza abaixo de cerca de 500px de largura. A captura de mobile foi feita com um iframe de 375px.

## dir-1

Direção "Sinal ao vivo". Grafite quente com um único acento verde-fósforo, que significa só "chegou em runtime". O acento aparece apenas na varredura de chegada e no Raio-X.

**Rodada 0 (render quebrado)**
- Nenhum componente remoto aparecia: `renderSummary()` rodava durante o mount, antes de `summary` ser atribuído (TDZ/undefined). Corrigido: a referência agora é declarada antes.
- A transição de chegada (clip-path + `data-arrived`) ficava presa no meio durante o headless. Agora é um `@keyframes` com `animation-delay` por elemento e `fill: both`, então o estado final é sempre visível.

**Rodada 1: os 3 piores**
1. A grade estourava a largura no mobile (`1fr` sem `minmax(0, …)` e `min-width` no botão). Agora todas as grades usam `minmax(0, 1fr)`, e no mobile o botão ocupa a largura toda.
2. No Raio-X, a etiqueta cobria o título do banner e o título "Treino" da vitrine RSC. Criei os modificadores `--tag-br`/`--tag-tr`: banner e vitrine levam a etiqueta no canto inferior direito, e o fallback no direito.
3. O resumo fixo do Raio-X (caixa de 300px) cobria a vitrine e o slot de fallback ficava fora do quadro. O resumo virou uma pílula de uma linha ao lado do botão, e a captura cheia passou a ter 3100px.

**Rodada 2: os 3 piores**
1. O "mobile" parecia estourar, mas era um artefato: o Chrome headless impõe largura mínima de cerca de 500px. Passei a capturar por um iframe de 375px. O problema real que apareceu: a marca quebrava em duas linhas. Agora tem `nowrap`, e no mobile o carrinho vira ícone de sacola + badge (a palavra fica visível só para leitor de tela).
2. As etiquetas do Raio-X no mobile eram truncadas ("island (us…", "registry :…"). No mobile elas mostram só valores (nome, tipo, status, origem), sem rótulos, "hidrata" e "render".
3. A pílula de resumo ficava embaixo do botão Raio-X (right 152 → 200px). A etiqueta do banner no mobile foi para o topo, para não cobrir o subtítulo.
- Robustez: os islands "visible" também hidratam no primeiro clique (fallback de interação). Teste headless: 3× Tênis Runner + 1 Fone Studio deixou o badge em 4, e o toggle ligou o Raio-X e trocou o hash para #xray.
