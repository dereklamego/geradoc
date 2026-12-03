import { useRef } from "react";
import { Link } from "react-router-dom";
import { motion, useScroll, useTransform } from "framer-motion";
import { useUser } from "@/store/useAppStore";
import { DocumentSheet } from "@/components/site/DocumentSheet";
import { START_ITEMS } from "@/components/site/talao";

const rise = (delay: number) => ({
  initial: { opacity: 0, y: 24 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: 0.7, delay, ease: [0.22, 1, 0.36, 1] as const },
});

// Primeira tela: o que é e o que fazer, à esquerda; à direita, o próprio
// orçamento em PDF sobre a foto de quem vai mandá-lo ao cliente.
export function Hero() {
  const user = useUser();
  const ref = useRef<HTMLElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end start"] });
  const photoScale = useTransform(scrollYProgress, [0, 1], [1, 1.08]);
  const sheetY = useTransform(scrollYProgress, [0, 1], [0, -60]);

  return (
    <section ref={ref} className="bg-[var(--g-paper)] text-[var(--g-navy)] overflow-hidden">
      <div className="g-wrap grid lg:grid-cols-12 gap-10 lg:gap-6 pt-8 md:pt-14 lg:pt-10 pb-16 lg:pb-12 lg:min-h-[calc(100svh-72px)] items-center">
        <div className="lg:col-span-5 lg:pr-6">
          <motion.h1
            initial={{ y: 24 }}
            animate={{ y: 0 }}
            transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
            className="text-[clamp(2.75rem,1.4rem+4.6vw,5.25rem)] leading-[0.95] max-w-[12ch]"
          >
            Orçamento em dois minutos
          </motion.h1>
          <motion.p {...rise(0.1)} className="g-lead font-medium mt-6 max-w-[30ch]">
            Orçamento, ordem de serviço e recibo em PDF, com a sua marca, prontos para mandar ao cliente.
          </motion.p>
          <motion.div {...rise(0.2)} className="mt-8 flex flex-col sm:flex-row sm:items-center gap-4">
            <Link to={user ? "/app/gerador" : "/register"} className="g-btn">
              {user ? "Gerar um documento" : "Criar conta grátis"}
            </Link>
            <a href="#talao" className="g-link font-medium sm:px-2 py-2">Montar um orçamento aqui</a>
          </motion.div>
          <motion.p {...rise(0.3)} className="mt-6 max-w-[40ch]">
            Grátis para 2 documentos por mês, sem cartão. Feito para eletricista, encanador, pintor, pedreiro,
            técnico de ar-condicionado e quem mais vive de serviço.
          </motion.p>
        </div>

        <div className="lg:col-span-7 relative h-[min(560px,72svh)] sm:h-[620px] lg:h-[min(780px,calc(100svh-140px))]">
          <motion.figure {...rise(0.1)} className="absolute inset-0 lg:left-[14%] overflow-hidden bg-[var(--g-mist)]">
            <motion.img
              style={{ scale: photoScale }}
              src="/img/oficio/eletricista.jpg"
              fetchPriority="high"
              alt="Eletricista de capacete trabalhando num quadro de distribuição"
              width={1600}
              height={1200}
              className="absolute inset-0 w-full h-full object-cover object-[60%_45%] origin-top"
            />
          </motion.figure>
          <motion.div
            initial={{ opacity: 0, y: 48, rotate: 0 }}
            animate={{ opacity: 1, y: 0, rotate: -2.5 }}
            transition={{ duration: 0.9, delay: 0.35, ease: [0.22, 1, 0.36, 1] }}
            style={{ y: sheetY }}
            className="absolute left-3 right-10 sm:right-auto bottom-0 lg:left-0 sm:w-[min(520px,82%)] origin-bottom-left"
          >
            <DocumentSheet type="orcamento" items={START_ITEMS} plan="profissional" />
          </motion.div>
        </div>
      </div>
    </section>
  );
}
