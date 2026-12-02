import { useState } from "react";
import { Link } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { useUser } from "@/store/useAppStore";
import { DocumentSheet } from "@/components/site/DocumentSheet";
import { Reveal, RevealItem } from "@/components/site/Reveal";
import { CATALOG, DOC_TYPES, START_ITEMS, money, type DocType, type LineItem, type PlanPreview } from "@/components/site/talao";

const FIELD: Record<DocType, string> = {
  orcamento: "#eff1ec",
  os: "#e4e9e6",
  recibo: "#dcebdc",
};

const SAY: Record<DocType, string> = {
  orcamento: "um orçamento",
  os: "uma OS",
  recibo: "um recibo",
};

// O seletor de tipo do gerador, ampliado até virar cartaz. Ele funciona:
// trocar o tipo muda a cor do campo, uma palavra do título e o documento
// da seção seguinte.
export function TypeSwitch({ type, onChange }: { type: DocType; onChange: (t: DocType) => void }) {
  return (
    <motion.section
      aria-labelledby="tipo-titulo"
      animate={{ backgroundColor: FIELD[type] }}
      transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
      style={{ backgroundColor: FIELD[type] }}
      className="relative overflow-hidden min-h-[86svh] md:min-h-[92svh] text-[var(--g-navy)]"
    >
      <Reveal className="g-wrap pt-[clamp(64px,8vw,120px)] relative z-10 max-w-[560px] md:max-w-[640px]">
        <RevealItem>
          <h2 id="tipo-titulo" className="text-[clamp(32px,3.4vw,52px)]">
            Hoje sai{" "}
            <AnimatePresence mode="wait" initial={false}>
              <motion.span
                key={type}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -12 }}
                transition={{ duration: 0.22 }}
                className="inline-block"
              >
                {SAY[type]}
              </motion.span>
            </AnimatePresence>
          </h2>
        </RevealItem>
        <RevealItem>
          <p className="mt-5 max-w-[40ch] font-medium">
            Os três saem do mesmo gerador, com o mesmo layout e numeração em sequência dentro da sua conta.
            O recibo é um comprovante simples de pagamento, não uma nota fiscal.
          </p>
        </RevealItem>
      </Reveal>

      <div
        data-ui
        role="radiogroup"
        aria-label="Tipo de documento"
        className="absolute right-0 bottom-0 md:bottom-[8svh] left-[var(--g-margin)] md:left-auto md:w-[62vw] text-[clamp(52px,10.5vh,120px)] max-md:text-[10.5vw]"
      >
        <div className="bg-[var(--g-navy)] p-[0.12em] pr-0 flex flex-col gap-[0.08em]">
          {DOC_TYPES.map((d) => {
            const on = d.id === type;
            return (
              <button
                key={d.id}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => onChange(d.id)}
                className={`on-dark relative text-left whitespace-nowrap font-extrabold tracking-[-0.04em] leading-none px-[0.32em] py-[0.18em] transition-[background-color,color,transform] duration-200 active:translate-x-1 ${
                  on ? "bg-white text-[var(--g-navy)]" : "bg-[var(--g-navy)] text-white/80 hover:text-white hover:bg-[#22303d]"
                }`}
              >
                {d.label}
              </button>
            );
          })}
        </div>
      </div>
    </motion.section>
  );
}

// O talão vivo: o mesmo documento que o MestreDocs gera, com serviços que você
// adiciona e quantidades que você muda. O total e o número são do documento.
export function LiveTalao({ type }: { type: DocType }) {
  const user = useUser();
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
    <section id="talao" aria-labelledby="talao-titulo" className="bg-[var(--g-navy)] text-white py-[clamp(80px,8.5vw,128px)] scroll-mt-4">
      <div className="g-wrap grid lg:grid-cols-12 gap-12 lg:gap-6 items-start">
        <Reveal className="lg:col-span-7 order-2 lg:order-1 lg:sticky lg:top-8">
          <RevealItem>
            <DocumentSheet type={type} items={items} plan={plan} onQty={changeQty} className="max-w-[720px]" />
          </RevealItem>
        </Reveal>

        <Reveal className="lg:col-span-5 lg:pl-8 order-1 lg:order-2 lg:sticky lg:top-8 on-dark">
          <RevealItem>
            <h2 id="talao-titulo" className="g-head">Monte o seu aqui</h2>
          </RevealItem>
          <RevealItem>
            <p className="mt-6 max-w-[40ch]">
              Adicione serviços do catálogo e mude as quantidades. O total soma sozinho, como no gerador.
            </p>
          </RevealItem>

          <RevealItem>
            <ul className="mt-8 space-y-[6px]" aria-label="Catálogo de serviços de exemplo">
              {CATALOG.map((c) => (
                <li key={c.id}>
                  <button
                    type="button"
                    onClick={() => add(c.id)}
                    className="group w-full flex items-center justify-between gap-4 bg-white/[0.08] hover:bg-white/[0.16] active:scale-[0.99] px-4 py-3 text-left transition"
                  >
                    <span className="font-medium">{c.name}</span>
                    <span className="flex items-center gap-4 g-num">
                      {money(c.price)}
                      <span className="font-extrabold text-[var(--g-leaf)] transition-transform group-hover:translate-x-0.5">
                        Adicionar
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </RevealItem>

          <RevealItem>
            <fieldset className="mt-8">
              <legend className="font-medium mb-3">Ver o PDF como no plano</legend>
              <div className="inline-flex bg-white/[0.08] p-1">
                {(["gratuito", "profissional"] as const).map((p) => (
                  <label
                    key={p}
                    className={`cursor-pointer px-4 py-2 font-medium transition-colors has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-white ${
                      plan === p ? "bg-white text-[var(--g-navy)]" : "text-white hover:bg-white/10"
                    }`}
                  >
                    <input type="radio" name="plano-preview" value={p} checked={plan === p} onChange={() => setPlan(p)} className="sr-only" />
                    {p === "gratuito" ? "Gratuito" : "Profissional"}
                  </label>
                ))}
              </div>
              <p className="mt-3 text-white/80 g-small max-w-[44ch]">
                {plan === "gratuito"
                  ? "No gratuito, o PDF sai com marca d'água do MestreDocs."
                  : "Nos planos pagos, o PDF sai com a sua logo e sem marca d'água."}
              </p>
            </fieldset>
          </RevealItem>

          <RevealItem>
            <Link to={user ? "/app/gerador" : "/register"} className="g-btn g-btn--green mt-10 w-full sm:w-auto">
              {user ? "Abrir o gerador" : "Criar conta e gerar o PDF"}
            </Link>
          </RevealItem>
        </Reveal>
      </div>
    </section>
  );
}
