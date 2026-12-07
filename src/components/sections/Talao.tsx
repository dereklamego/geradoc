import { useState } from "react";
import { Link } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { useUser } from "@/store/useAppStore";
import { DocumentSheet } from "@/components/site/DocumentSheet";
import { Reveal, RevealItem } from "@/components/site/Reveal";
import { CATALOG, DOC_TYPES, START_ITEMS, money, type DocType, type LineItem, type PlanPreview } from "@/components/site/talao";

// O gerador de verdade, em miniatura: escolha o tipo, adicione serviços,
// mude as quantidades. O documento ao lado é o mesmo PDF que o MestreDocs
// gera, e o total soma sozinho.
export function LiveTalao() {
  const user = useUser();
  const [type, setType] = useState<DocType>("orcamento");
  const [items, setItems] = useState<LineItem[]>(START_ITEMS);
  const [plan, setPlan] = useState<PlanPreview>("gratuito");

  const add = (id: string) =>
    setItems((cur) => {
      const found = cur.find((i) => i.id === id);
      if (found) return cur.map((i) => (i.id === id ? { ...i, qty: i.qty + 1 } : i));
      const base = CATALOG.find((c) => c.id === id)!;
      return [...cur, { ...base, qty: 1 }];
    });

  const changeQty = (id: string, delta: number) =>
    setItems((cur) => cur.map((i) => (i.id === id ? { ...i, qty: i.qty + delta } : i)).filter((i) => i.qty > 0));

  return (
    <section
      id="monte"
      aria-labelledby="monte-titulo"
      className="bg-[var(--g-paper)] text-[var(--g-navy)] py-[clamp(96px,10vw,176px)] scroll-mt-4"
    >
      <div className="g-wrap grid grid-cols-[minmax(0,1fr)] lg:grid-cols-12 gap-x-6 gap-y-10 items-start">
        <Reveal className="lg:col-span-5 lg:row-start-1">
          <RevealItem>
            <h2 id="monte-titulo" className="g-lead font-extrabold">Monte o seu aqui</h2>
          </RevealItem>
          <RevealItem>
            <div
              role="radiogroup"
              aria-label="Tipo de documento"
              className="mt-4 flex flex-wrap lg:flex-col gap-x-5 gap-y-1"
            >
              {DOC_TYPES.map((d) => {
                const on = d.id === type;
                return (
                  <button
                    key={d.id}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    onClick={() => setType(d.id)}
                    className={`text-left whitespace-nowrap font-extrabold tracking-[-0.035em] leading-[1.1] text-[26px] lg:text-[clamp(40px,4vw,64px)] py-1 transition-[color,transform] duration-200 hover:translate-x-1 ${
                      on ? "text-[var(--g-navy)]" : "text-[var(--g-soft)]/60 hover:text-[var(--g-soft)]"
                    }`}
                  >
                    {d.label}
                  </button>
                );
              })}
            </div>
          </RevealItem>
        </Reveal>

        <div className="lg:col-start-7 lg:col-span-6 lg:row-start-1 lg:row-span-2 lg:sticky lg:top-6 -mx-[var(--g-margin)] lg:mx-0 lg:mr-[calc(-1*var(--g-margin))]">
          <div className="g-cut bg-[var(--g-mist)] px-[var(--g-margin)] py-8 md:p-14 lg:min-h-[86svh]">
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={type}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.2 }}
              >
                <DocumentSheet type={type} items={items} plan={plan} onQty={changeQty} className="max-w-[560px]" />
              </motion.div>
            </AnimatePresence>
          </div>
        </div>

        <Reveal className="lg:col-span-5 lg:row-start-2">
          <RevealItem>
            <p className="max-w-[40ch]">Toque num serviço para colocar no documento. Mude a quantidade no próprio documento.</p>
          </RevealItem>
          <RevealItem>
            <ul className="mt-5 space-y-[6px]" aria-label="Catálogo de serviços de exemplo">
              {CATALOG.map((c) => (
                <li key={c.id}>
                  <button
                    type="button"
                    onClick={() => add(c.id)}
                    className="group w-full min-h-[56px] flex items-center justify-between gap-4 bg-[var(--g-mist)] hover:bg-[var(--g-green)] active:scale-[0.99] px-4 py-3 text-left transition"
                  >
                    <span className="font-medium">{c.name}</span>
                    <span className="flex items-center gap-3 g-num shrink-0">
                      {money(c.price)}
                      <span aria-hidden className="grid place-items-center w-8 h-8 bg-[var(--g-accent)] text-white font-extrabold text-xl leading-none transition-transform group-hover:scale-110">
                        +
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </RevealItem>

          <RevealItem>
            <fieldset className="mt-8">
              <legend className="font-semibold mb-3">Ver o PDF como no plano</legend>
              <div className="inline-flex bg-[var(--g-mist)] p-1">
                {(["gratuito", "profissional"] as const).map((p) => (
                  <label
                    key={p}
                    className={`cursor-pointer min-h-[44px] grid place-items-center px-5 font-semibold transition-colors has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-[var(--g-navy)] ${
                      plan === p ? "bg-[var(--g-navy)] text-white" : "hover:bg-[var(--g-green)]"
                    }`}
                  >
                    <input type="radio" name="plano-preview" value={p} checked={plan === p} onChange={() => setPlan(p)} className="sr-only" />
                    {p === "gratuito" ? "Gratuito" : "Profissional"}
                  </label>
                ))}
              </div>
              <p className="mt-3 max-w-[44ch]">
                {plan === "gratuito"
                  ? "No gratuito, o PDF sai com a marca d'água do MestreDocs."
                  : "Nos planos pagos, o PDF sai com a sua logo e sem marca d'água."}
              </p>
            </fieldset>
          </RevealItem>

          <RevealItem>
            <Link to={user ? "/app/gerador" : "/register"} className="g-btn mt-10 w-full sm:w-auto">
              {user ? "Abrir o gerador" : "Criar conta e gerar o PDF"}
            </Link>
          </RevealItem>
        </Reveal>
      </div>
    </section>
  );
}
