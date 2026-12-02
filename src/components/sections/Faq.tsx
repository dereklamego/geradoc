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
    a: "Não. O plano gratuito não pede cartão e inclui 2 documentos por mês, com marca d'água. O cartão só entra quando você assina o Profissional ou o Empresarial.",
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

// Perguntas em lista, uma aberta por vez. Cada uma é um bloco de papel
// sobre o campo cinza; o sinal à direita diz se abre ou fecha.
export function Faq() {
  const [open, setOpen] = useState(0);

  return (
    <section aria-labelledby="faq-titulo" className="bg-[var(--g-mist)] py-[clamp(80px,8.5vw,128px)]">
      <Reveal className="g-wrap md:grid md:grid-cols-12 md:gap-6">
        <RevealItem className="md:col-start-3 md:col-span-8">
          <h2 id="faq-titulo" className="g-head mb-12">Antes de assinar</h2>
        </RevealItem>

        <RevealItem className="md:col-start-3 md:col-span-8">
          <ul className="space-y-2">
            {faqs.map((f, i) => {
              const isOpen = open === i;
              return (
                <li key={f.topic} className="bg-[var(--g-paper)] text-[var(--g-navy)]">
                  <h3>
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      aria-controls={`faq-${i}`}
                      onClick={() => setOpen(isOpen ? -1 : i)}
                      className="group w-full flex items-center justify-between gap-6 text-left px-5 md:px-7 py-5 min-h-[64px] g-lead font-medium tracking-tight leading-snug"
                    >
                      <span className="transition-transform duration-200 group-hover:translate-x-1">{f.q}</span>
                      <span
                        aria-hidden
                        className={`shrink-0 grid place-items-center w-10 h-10 font-extrabold text-2xl leading-none transition-colors duration-300 ${
                          isOpen ? "bg-[var(--g-accent)] text-white" : "bg-[var(--g-mist)]"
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
                        transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
                        className="overflow-hidden"
                      >
                        <p className="px-5 md:px-7 pb-6 max-w-[60ch]">{f.a}</p>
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
