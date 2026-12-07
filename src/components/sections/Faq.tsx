import { Link } from "react-router-dom";
import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Reveal, RevealItem } from "@/components/site/Reveal";

const faqs = [
  {
    topic: "Nota fiscal",
    q: "O recibo substitui a nota fiscal?",
    a: "Não. O recibo do MestreDocs é um comprovante simples de pagamento. Quando a nota fiscal for obrigatória, ela continua sendo emitida pelo sistema da sua prefeitura ou pelo portal do MEI.",
  },
  {
    topic: "Cartão",
    q: "Preciso de cartão para começar?",
    a: "Não. O plano gratuito não pede cartão e inclui 5 documentos por mês, com marca d'água. O cartão só entra quando você assina o Profissional ou o Empresarial.",
  },
  {
    topic: "Limite",
    q: "E quando acabam os documentos do mês?",
    a: "O gerador avisa que o limite do plano foi atingido e não cria novos documentos até o mês virar. Se precisar de mais antes disso, troque de plano pela sua conta.",
  },
  {
    topic: "Contrato",
    q: "O MestreDocs faz contrato?",
    a: "Não. Ele gera três documentos: orçamento, ordem de serviço e recibo. Todos saem do mesmo gerador, com o mesmo layout.",
  },
  {
    topic: "Sua marca",
    q: "Dá para colocar a minha logo no PDF?",
    a: "Sim, nos planos Profissional e Empresarial. Você cadastra a logo, a cor e os dados da empresa uma vez, e eles entram em todo documento, sem marca d'água.",
  },
  {
    topic: "Cancelar",
    q: "Como cancelo a assinatura?",
    a: "Pela tela de assinatura, dentro da sua conta. Você também troca de plano por lá, sem falar com ninguém.",
  },
];

// Perguntas frequentes no formato de sempre: título à esquerda, perguntas
// que abrem e fecham à direita. Uma aberta por vez.
export function Faq() {
  const [open, setOpen] = useState(0);

  return (
    <section aria-labelledby="faq-titulo" className="bg-[var(--g-mist)] py-[clamp(96px,10vw,176px)]">
      <Reveal className="g-wrap grid grid-cols-[minmax(0,1fr)] lg:grid-cols-12 gap-x-6 gap-y-10">
        <RevealItem className="lg:col-span-4">
          <h2 id="faq-titulo" className="g-head max-w-[10ch]">Perguntas frequentes</h2>
          <p className="mt-6 max-w-[34ch]">
            Não achou o que procura? Veja a{" "}
            <Link to="/ajuda" className="underline underline-offset-4 font-semibold">Central de ajuda</Link>.
          </p>
        </RevealItem>

        <RevealItem className="lg:col-start-6 lg:col-span-7">
          <ul className="space-y-2">
            {faqs.map((f, i) => {
              const isOpen = open === i;
              return (
                <li key={f.topic} className="bg-[var(--g-paper)]">
                  <h3>
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      aria-controls={`faq-${i}`}
                      onClick={() => setOpen(isOpen ? -1 : i)}
                      className="group w-full min-h-[64px] flex items-center justify-between gap-6 text-left px-5 md:px-6 py-4 text-[1.125rem] md:text-[1.25rem] font-semibold tracking-[-0.01em] leading-snug"
                    >
                      {f.q}
                      <span
                        aria-hidden
                        className={`shrink-0 grid place-items-center w-9 h-9 text-2xl leading-none transition-colors duration-300 ${
                          isOpen ? "bg-[var(--g-accent)] text-white" : "bg-[var(--g-mist)] group-hover:bg-[var(--g-green)]"
                        }`}
                      >
                        <span className={`block transition-transform duration-300 ${isOpen ? "rotate-45" : ""}`}>+</span>
                      </span>
                    </button>
                  </h3>
                  <AnimatePresence initial={false}>
                    {isOpen && (
                      <motion.div
                        id={`faq-${i}`}
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: "auto", opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
                        className="overflow-hidden"
                      >
                        <p className="px-5 md:px-6 pb-6 max-w-[60ch]">{f.a}</p>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </li>
              );
            })}
          </ul>
        </RevealItem>
      </Reveal>
    </section>
  );
}
