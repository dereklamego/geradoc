import { Reveal, RevealItem } from "@/components/site/Reveal";

// A barra de progresso do gerador, ampliada até ocupar a página. A largura de
// cada etapa segue o tempo que ela leva: escolher cliente e tipo é um toque,
// montar os serviços é onde o trabalho está.
const steps = [
  {
    time: "Um toque",
    grow: 1,
    clause: "Primeiro, escolha o cliente. Os dados dele entram no documento sem digitar de novo.",
    bg: "bg-[var(--g-mist)]",
    ink: "text-[var(--g-navy)]",
  },
  {
    time: "Um toque",
    grow: 1,
    clause: "Depois, o tipo: orçamento, ordem de serviço ou recibo.",
    bg: "bg-[var(--g-mist)]",
    ink: "text-[var(--g-navy)]",
  },
  {
    time: "Um ou dois minutos",
    grow: 3.6,
    clause: "Em seguida, os serviços: puxe do seu catálogo, ajuste quantidade e preço. O total soma sozinho.",
    bg: "bg-[#dfe5dc]",
    ink: "text-[var(--g-navy)]",
  },
  {
    time: "Na hora",
    grow: 1.5,
    clause: "Por fim, o PDF: numerado, com os dados da sua empresa, guardado no histórico.",
    bg: "bg-[var(--g-accent)]",
    ink: "text-white",
  },
];

export function HowItWorks() {
  return (
    <section id="como-funciona" className="bg-[var(--g-paper)] py-[clamp(80px,8.5vw,128px)] scroll-mt-4">
      <Reveal className="g-wrap">
        <RevealItem>
          <h2 className="g-head max-w-[14ch] mb-16">Do cliente ao PDF</h2>
        </RevealItem>

        <RevealItem>
          <ol data-ui className="flex flex-col md:flex-row gap-[6px] md:h-[22vh] md:min-h-[180px]">
            {steps.map((s) => (
              <li
                key={s.clause}
                style={{ flexGrow: s.grow, flexBasis: 0, ["--h" as string]: s.grow }}
                className={`${s.bg} ${s.ink} min-h-[max(96px,calc(var(--h)*80px))] md:min-h-0 max-md:!basis-auto md:min-w-[12%] p-5 flex flex-col justify-between`}
              >
                <span className="font-extrabold text-[clamp(22px,2vw,30px)] leading-tight tracking-tight">{s.time}</span>
                <span className="md:sr-only mt-2 font-medium">{s.clause}</span>
              </li>
            ))}
          </ol>
        </RevealItem>

        <div aria-hidden className="hidden md:flex gap-[6px] mt-5">
          {steps.map((s) => (
            <p key={s.clause} style={{ flexGrow: s.grow, flexBasis: 0 }} className="min-w-[12%] pr-4 leading-snug max-w-none">
              <span className="block max-w-[22ch]">{s.clause}</span>
            </p>
          ))}
        </div>
      </Reveal>
    </section>
  );
}
