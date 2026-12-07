import { Reveal, RevealItem } from "@/components/site/Reveal";
import { CLIENT, START_ITEMS, money } from "@/components/site/talao";

// O mesmo documento, quatro vezes, cada vez mais completo: é o caminho do
// gerador, do cliente ao PDF. Cada campo de cor é um passo.
const steps = [
  { clause: "Primeiro, escolha o cliente. Os dados dele entram sem digitar de novo.", bg: "bg-[var(--g-mist)]", dark: false },
  { clause: "Depois, o tipo: orçamento, ordem de serviço ou recibo.", bg: "bg-[var(--g-green)]", dark: false },
  { clause: "Em seguida, os serviços do seu catálogo. O total soma sozinho.", bg: "bg-[var(--g-navy)]", dark: true },
  { clause: "Por fim, o PDF: numerado e com os dados da sua empresa.", bg: "bg-[var(--g-accent)]", dark: true },
];

const total = START_ITEMS.reduce((s, i) => s + i.qty * i.price, 0);

function MiniDoc({ stage }: { stage: number }) {
  return (
    <div data-ui className="w-[260px] max-w-full bg-white text-[#15202b] p-4 text-[13px] leading-snug transition-transform duration-150 group-hover:-translate-y-1.5">
      <div className="flex items-start justify-between gap-3 min-h-[38px]">
        <p className="font-extrabold text-[15px]">Elétrica Ramos</p>
        {stage >= 1 && (
          <p className="text-right">
            <span className="block font-extrabold uppercase text-[14px]">Orçamento</span>
            <span className="block text-[#4b5661] g-num">Nº 0042</span>
          </p>
        )}
      </div>
      <div className="mt-3 bg-[#f1f4f6] px-2 py-1.5">
        <p className="font-medium">{CLIENT.name}</p>
        <p className="text-[#4b5661]">Rua Augusta, 850, São Paulo</p>
      </div>
      {stage >= 2 ? (
        <ul className="mt-3 space-y-1 g-num">
          {START_ITEMS.map((i) => (
            <li key={i.id} className="flex justify-between gap-2">
              <span>{i.qty}× {i.name}</span>
              <span>{money(i.qty * i.price)}</span>
            </li>
          ))}
          <li className="flex justify-between gap-2 pt-1 font-extrabold text-[15px]">
            <span>Total</span>
            <span>{money(total)}</span>
          </li>
        </ul>
      ) : (
        <p className="mt-3 text-[#4b5661]">Nenhum serviço ainda</p>
      )}
      {stage >= 3 && (
        <p className="mt-3 bg-[#1e7f45] text-white font-extrabold text-center py-2">Baixar PDF</p>
      )}
    </div>
  );
}

export function HowItWorks() {
  return (
    <section id="como-funciona" aria-labelledby="como-titulo" className="scroll-mt-4">
      <Reveal className="grid md:grid-cols-2 xl:grid-cols-4">
        {steps.map((s, i) => (
          <RevealItem
            key={s.clause}
            className={`group ${s.bg} ${s.dark ? "text-white on-dark" : "text-[var(--g-navy)]"} px-[var(--g-margin)] md:px-7 pt-10 pb-10 md:pt-12 flex flex-col gap-8 xl:min-h-[600px]`}
          >
            {i === 0 && (
              <h2 id="como-titulo" className="g-head -mb-2">Como funciona</h2>
            )}
            <div className="xl:mt-auto xl:mb-auto">
              <MiniDoc stage={i} />
            </div>
            <p className="g-lead font-semibold max-w-[22ch]">{s.clause}</p>
          </RevealItem>
        ))}
      </Reveal>
    </section>
  );
}
