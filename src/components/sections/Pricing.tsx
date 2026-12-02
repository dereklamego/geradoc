import { Link } from "react-router-dom";
import { useUser } from "@/store/useAppStore";
import { Reveal, RevealItem } from "@/components/site/Reveal";

// Limites e recursos espelham src/lib/plans.ts e backend/src/shared/plans/limits.ts.
// O Profissional, o plano de quem já manda orçamento toda semana, vem escuro.
const plans = [
  {
    name: "Gratuito",
    price: "R$ 0",
    lines: ["2 documentos por mês", "Marca d'água no PDF", "Clientes, catálogo e histórico"],
    cta: "Começar grátis",
    dark: false,
  },
  {
    name: "Profissional",
    price: "R$ 29,90",
    lines: ["30 documentos por mês", "Sem marca d'água", "Sua logo no PDF", "Clientes, catálogo e histórico"],
    cta: "Assinar o Profissional",
    dark: true,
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
    dark: false,
  },
];

export function Pricing() {
  const user = useUser();
  const target = user ? "/app/assinatura" : "/register";

  return (
    <section id="planos" aria-labelledby="planos-titulo" className="bg-[var(--g-paper)] py-[clamp(80px,8.5vw,128px)] scroll-mt-4">
      <Reveal className="g-wrap relative">
        <RevealItem>
          <h2 id="planos-titulo" className="g-head">Três planos, por mês</h2>
        </RevealItem>

        <div className="mt-12 md:mt-16 grid lg:grid-cols-3 gap-3 items-stretch">
          {plans.map((p) => (
            <RevealItem key={p.name} className="flex">
              <article
                className={`flex-1 flex flex-col ${p.dark ? "bg-[var(--g-navy)] text-white on-dark" : "bg-[var(--g-mist)] text-[var(--g-navy)]"}`}
                aria-label={`Plano ${p.name}`}
              >
                <div className="p-7 md:p-9 flex-1">
                  <h3 className="g-lead font-extrabold tracking-tight">{p.name}</h3>
                  <p className="mt-3 font-extrabold text-[44px] lg:text-[56px] leading-none tracking-[-0.04em] g-num">
                    {p.price}
                    <span className="font-medium tracking-normal text-[0.4em]">/mês</span>
                  </p>
                  <ul className="mt-8 space-y-2 font-medium">
                    {p.lines.map((l) => (
                      <li key={l} className="flex gap-3">
                        <span aria-hidden className={`mt-[0.55em] w-2 h-2 shrink-0 ${p.dark ? "bg-[var(--g-leaf)]" : "bg-[var(--g-accent)]"}`} />
                        {l}
                      </li>
                    ))}
                  </ul>
                </div>
                <div className="p-7 md:p-9 pt-0 md:pt-0">
                  <Link to={target} className={`g-btn w-full ${p.dark ? "" : "g-btn--ink"}`}>
                    {p.cta}
                  </Link>
                </div>
              </article>
            </RevealItem>
          ))}
        </div>
        <RevealItem>
          <p className="mt-8 max-w-[60ch]">
            Comece no gratuito, sem cartão. Troque de plano ou cancele pela sua conta. Os ciclos trimestral e anual
            aparecem na tela de assinatura, com o valor antes do pagamento.
          </p>
        </RevealItem>
      </Reveal>
    </section>
  );
}
