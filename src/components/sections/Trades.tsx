import { Reveal, RevealItem } from "@/components/site/Reveal";

// Quem usa o MestreDocs, em blocos: o nome do ofício com um serviço típico
// dele, e fotos de quem trabalha com isso no Brasil, cortadas com a dobra do
// canto. As cores giram em pares fixos da paleta.
type Cell =
  | { kind: "word"; word: string; caption: string; long?: boolean }
  | { kind: "photo"; src: string; alt: string; pos?: string };

const cells: Cell[] = [
  { kind: "word", word: "Eletricista", caption: "troca de disjuntor" },
  { kind: "photo", src: "/img/oficio/obra-elevador-sp.jpg", alt: "Operário no elevador de uma obra, com prédios de São Paulo ao fundo", pos: "20% 50%" },
  { kind: "word", word: "Encanador", caption: "conserto de vazamento" },
  { kind: "word", word: "Pintor", caption: "pintura de sala" },
  { kind: "photo", src: "/img/oficio/trabalhador-obra.jpg", alt: "Trabalhador de uniforme laranja, capacete e luvas numa obra em Brasília", pos: "55% 30%" },
  { kind: "word", word: "Pedreiro", caption: "reboco de parede" },
  { kind: "word", word: "Ar-condicionado", caption: "instalação de split", long: true },
  { kind: "photo", src: "/img/oficio/eletricista-poste.jpg", alt: "Eletricista no alto de um poste, em Araxá, Minas Gerais", pos: "50% 40%" },
];

const pairs = [
  "bg-[var(--g-mist)] text-[var(--g-navy)]",
  "bg-[var(--g-green)] text-[var(--g-navy)]",
  "bg-[var(--g-navy)] text-white",
  "bg-[var(--g-accent)] text-white",
];

export function Trades() {
  let w = 0;
  return (
    <section aria-labelledby="oficios-titulo" className="bg-[var(--g-paper)] pb-[clamp(96px,10vw,176px)]">
      <Reveal className="g-wrap mb-10 md:mb-14 grid md:grid-cols-12 gap-6 items-end">
        <RevealItem className="md:col-span-7">
          <h2 id="oficios-titulo" className="g-head max-w-[12ch]">Para quem vive de serviço</h2>
        </RevealItem>
        <RevealItem className="md:col-span-5">
          <p className="max-w-[40ch]">
            Eletricista, encanador, pintor, pedreiro, técnico de ar-condicionado e quem mais manda orçamento para o
            cliente: os serviços e os preços são seus.
          </p>
        </RevealItem>
      </Reveal>

      <Reveal className="px-2 grid grid-cols-2 md:grid-cols-4 gap-2">
        {cells.map((c) => {
          if (c.kind === "photo") {
            return (
              <RevealItem key={c.src} className="aspect-square overflow-hidden">
                <figure className="g-cut g-cut-sm h-full w-full overflow-hidden bg-[var(--g-mist)]">
                  <img
                    src={c.src}
                    alt={c.alt}
                    loading="lazy"
                    width={800}
                    height={800}
                    style={{ objectPosition: c.pos }}
                    className="w-full h-full object-cover transition-transform duration-700 ease-out hover:scale-[1.04]"
                  />
                </figure>
              </RevealItem>
            );
          }
          const tone = pairs[w++ % pairs.length];
          return (
            <RevealItem key={c.word} className={`aspect-square relative ${tone}`} style={{ containerType: "inline-size" }}>
              <p className="absolute inset-0 flex flex-col items-center justify-end px-3 pb-[18px] text-center">
                <span
                  className="flex-1 grid place-items-center font-extrabold tracking-[-0.04em] leading-none"
                  style={{ fontSize: c.long ? "9cqi" : "13cqi" }}
                >
                  {c.word}
                </span>
                <span className="text-[14px] font-medium opacity-90">{c.caption}</span>
              </p>
            </RevealItem>
          );
        })}
      </Reveal>
    </section>
  );
}
