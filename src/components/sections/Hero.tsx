import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { useUser } from "@/store/useAppStore";
import { DocumentSheet } from "@/components/site/DocumentSheet";
import { START_ITEMS } from "@/components/site/talao";

const ease = [0.22, 1, 0.36, 1] as const;
const rise = (delay: number) => ({
  initial: { opacity: 0, y: 24 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: 0.7, delay, ease },
});

// Primeira tela: o que é e o que fazer, à esquerda. À direita, a foto de quem
// manda o orçamento, cortada com a dobra do canto do logotipo, e o próprio
// orçamento em PDF por cima, reto e inteiro.
export function Hero() {
  const user = useUser();

  return (
    <section className="bg-[var(--g-paper)] text-[var(--g-navy)] overflow-hidden">
      <div className="g-wrap grid grid-cols-[minmax(0,1fr)] lg:grid-cols-12 gap-x-6 gap-y-10 pt-6 md:pt-12 lg:pt-8 pb-0 lg:min-h-[calc(100svh-72px)]">
        <div className="lg:col-span-5 lg:self-center lg:pb-24">
          <motion.h1 {...rise(0)} className="text-[clamp(3rem,1.6rem+4.4vw,5.25rem)] leading-[0.95] max-w-[11ch]">
            Orçamento em dois minutos
          </motion.h1>
          <motion.p {...rise(0.08)} className="g-lead font-medium mt-6 max-w-[30ch]">
            Orçamento, ordem de serviço e recibo em PDF, com a sua marca, prontos para mandar ao cliente.
          </motion.p>
          <motion.div {...rise(0.16)} className="mt-8 flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-6">
            <Link to={user ? "/app/gerador" : "/register"} className="g-btn w-full sm:w-auto">
              {user ? "Gerar um documento" : "Criar conta grátis"}
            </Link>
            <a href="#monte" className="g-link font-semibold py-2 text-center sm:text-left">
              Ver um orçamento pronto
            </a>
          </motion.div>
          <motion.p {...rise(0.24)} className="mt-6 max-w-[38ch]">
            Grátis para 5 documentos por mês, sem cartão.
          </motion.p>
        </div>

        <div className="lg:col-span-7 relative -mx-[var(--g-margin)] lg:mr-[calc(-1*var(--g-margin))] lg:ml-0 max-h-[760px] lg:max-h-none overflow-hidden lg:overflow-visible">
          <motion.figure
            initial={{ clipPath: "inset(0 0 100% 0)" }}
            animate={{ clipPath: "inset(0 0 0% 0)" }}
            transition={{ duration: 1.1, ease }}
            className="relative h-[340px] sm:h-[440px] lg:absolute lg:h-auto lg:inset-0 lg:left-[16%]"
          >
            <div className="g-cut absolute inset-0 overflow-hidden bg-[var(--g-mist)]">
              <motion.img
                initial={{ scale: 1.12 }}
                animate={{ scale: 1 }}
                transition={{ duration: 1.4, ease }}
                src="/img/oficio/eletricista-luminaria.jpg"
                fetchPriority="high"
                alt="Eletricista de uniforme laranja e capacete instalando uma luminária no teto, do alto de uma escada"
                width={1600}
                height={1079}
                className="absolute inset-0 w-full h-full object-cover object-[50%_35%]"
              />
            </div>
          </motion.figure>

          {/* O rodapé do PDF passa da borda da seção: só o essencial fica à vista. */}
          <div className="relative -mt-[120px] mx-[var(--g-margin)] sm:w-[460px] lg:mx-0 lg:mt-0 lg:absolute lg:left-0 lg:bottom-0 lg:translate-y-[10%]">
            <motion.div
              initial={{ opacity: 0, y: 40 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.9, delay: 0.45, ease }}
            >
              <DocumentSheet type="orcamento" items={START_ITEMS} plan="profissional" />
            </motion.div>
          </div>
        </div>
      </div>
    </section>
  );
}
