// Esqueleto de carregamento do banner (mfe.skeleton). A altura do banner depende do texto (título
// com fonte que cresce com a tela), então o esqueleto repete a MESMA estrutura e as mesmas classes
// de fonte e espaçamento, com faixas no lugar das palavras: selo + título em 2 linhas + subtítulo em
// 2 linhas (o uso típico). Assim a altura bate em qualquer largura de tela.
const bar = "inline-block rounded-md bg-signal-ink/10 align-middle text-transparent motion-safe:animate-pulse";

export default function PromoBannerSkeleton() {
  return (
    <section
      aria-busy="true"
      aria-label="Carregando banner"
      className="relative flex min-h-[300px] flex-col justify-end overflow-hidden rounded-xl border border-transparent bg-signal px-[22px] text-signal-ink pt-10 pb-9 md:min-h-[340px] md:px-14 md:pt-[72px] md:pb-16"
    >
      <span className="relative mb-5 inline-flex h-[22px] w-56 rounded-md bg-signal-ink/10 motion-safe:animate-pulse" />
      <h1 className="relative m-0 max-w-[11ch] font-display text-[40px] leading-[0.95] font-bold tracking-[-0.035em] select-none md:text-[clamp(44px,7.2vw,104px)]">
        <span className={`${bar} w-[6ch]`}>Semana</span>
        <br />
        <span className={`${bar} w-[9ch]`}>componentes</span>
      </h1>
      <p className="relative mt-6 mb-0 max-w-[44ch] text-[17px] select-none md:text-[19px]">
        <span className={`${bar} w-[40ch]`}>.</span>
        <br />
        <span className={`${bar} w-[24ch]`}>.</span>
      </p>
    </section>
  );
}
