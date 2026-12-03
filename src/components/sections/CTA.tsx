import { Link } from "react-router-dom";
import { useUser } from "@/store/useAppStore";
import { Reveal, RevealItem } from "@/components/site/Reveal";

// O único campo verde da página: a pergunta e as duas respostas.
export function CTA() {
  const user = useUser();
  const target = user ? "/app/gerador" : "/register";

  return (
    <section aria-labelledby="cta-titulo" className="site on-dark bg-[var(--g-accent)] text-white">
      <Reveal className="g-wrap min-h-[72svh] grid md:grid-cols-12 gap-10 md:gap-6 items-end py-[clamp(72px,8vw,128px)]">
        <RevealItem className="md:col-span-7">
          <h2 id="cta-titulo" className="text-[clamp(3.5rem,1.5rem+7vw,8.5rem)] leading-[0.92] max-w-[9ch]">
            Qual sai primeiro?
          </h2>
        </RevealItem>

        <RevealItem className="md:col-span-5">
          <div className="flex flex-col sm:flex-row gap-3">
            <Link to={target} className="g-btn g-btn--paper flex-1 h-14 text-lg">
              Um orçamento
            </Link>
            <Link to={target} className="g-btn g-btn--ink flex-1 h-14 text-lg">
              Um recibo
            </Link>
          </div>
          <p className="mt-5 max-w-[40ch]">Os dois começam pelo mesmo cadastro grátis, sem cartão.</p>
        </RevealItem>
      </Reveal>
    </section>
  );
}
