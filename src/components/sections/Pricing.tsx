import { Link } from "react-router-dom";
import { useUser } from "@/store/useAppStore";
import { Reveal, RevealItem } from "@/components/site/Reveal";

// Limites e recursos espelham src/lib/plans.ts e backend/src/shared/plans/limits.ts.
// Os blocos sobem em degrau: o plano maior é literalmente maior. A faixa de
// baixo de cada bloco é o botão.
const plans = [
  {
    name: "Gratuito",
    price: "R$ 0",
    lines: ["5 documentos por mês", "Marca d'água no PDF", "Clientes, catálogo e histórico"],
    cta: "Começar grátis",
    tile: "bg-[var(--g-mist)] text-[var(--g-navy)]",
    strip: "bg-[#dfe3dc] hover:bg-[#d2d8ce] text-[var(--g-navy)]",
    h: "lg:min-h-[420px]",
  },
  {
    name: "Profissional",
    price: "R$ 29,90",
    lines: ["30 documentos por mês", "Sem marca d'água", "Sua logo no PDF", "Clientes, catálogo e histórico"],
    cta: "Assinar o Profissional",
    tile: "bg-[var(--g-green)] text-[var(--g-navy)]",
    strip: "bg-[var(--g-accent)] hover:bg-[var(--g-accent-deep)] text-white",
    h: "lg:min-h-[520px]",
  },
  {
    name: "Empresarial",
    price: "R$ 79,90",
    lines: [
      "Documentos sem limite",
      "Sem marca d'água",
      "Sua logo no PDF",
      "Clientes, catálogo e histórico",
      "Relatórios de faturamento e por tipo de documento",
    ],
    cta: "Assinar o Empresarial",
    tile: "bg-[var(--g-navy)] text-white on-dark",
    strip: "bg-[var(--g-navy-deep)] hover:bg-black text-white",
    h: "lg:min-h-[740px]",
  },
];

export function Pricing() {
  const user = useUser();
  const target = user ? "/app/assinatura" : "/register";

  return (
    <section id="planos" aria-labelledby="planos-titulo" className="bg-[var(--g-paper)] py-[clamp(96px,10vw,176px)] scroll-mt-4">
      <Reveal className="g-wrap grid grid-cols-[minmax(0,1fr)] lg:grid-cols-12 gap-5 lg:gap-2 items-end">
        <RevealItem className="lg:col-span-8 lg:row-start-1 lg:col-start-1 lg:self-start mb-8 lg:mb-0">
          <h2 id="planos-titulo" className="g-head">Três planos, por mês</h2>
        </RevealItem>

        {plans.map((p, i) => (
          <RevealItem key={p.name} className={`lg:col-span-4 lg:row-start-1 ${["lg:col-start-1", "lg:col-start-5", "lg:col-start-9"][i]} ${i < 2 ? "lg:row-start-1 lg:self-end" : ""}`}>
            <article aria-label={`Plano ${p.name}`} className={`${p.tile} ${p.h} flex flex-col`}>
              <div className="p-7 flex-1">
                <h3 className="g-lead font-extrabold tracking-tight">{p.name}</h3>
                <p className="mt-2 font-extrabold text-[44px] lg:text-[56px] leading-none tracking-[-0.04em] g-num">
                  {p.price}
                  <span className="font-medium tracking-normal text-[0.36em]"> /mês</span>
                </p>
                <ul className="mt-7 space-y-2">
                  {p.lines.map((l) => (
                    <li key={l} className="flex gap-3">
                      <span aria-hidden className={`g-dot mt-[0.45em] ${p.name === "Empresarial" ? "bg-[var(--g-leaf)]" : "bg-[var(--g-accent)]"}`} />
                      {l}
                    </li>
                  ))}
                </ul>
              </div>
              <Link
                to={target}
                className={`${p.strip} h-16 px-7 flex items-center justify-between font-extrabold text-[1.0625rem] transition-colors group`}
              >
                {p.cta}
                <span aria-hidden className="transition-transform duration-200 group-hover:translate-x-1">→</span>
              </Link>
            </article>
          </RevealItem>
        ))}
      </Reveal>
      <p className="g-wrap mt-8 max-w-[70ch]">
        Comece no gratuito, sem cartão. Troque de plano ou cancele pela sua conta, quando quiser. Os ciclos
        trimestral e anual aparecem na tela de assinatura, com o valor antes do pagamento.
      </p>
    </section>
  );
}
