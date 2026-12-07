import { Link } from "react-router-dom";
import { useUser } from "@/store/useAppStore";
import { Reveal, RevealItem } from "@/components/site/Reveal";

// Chamada final: faixa verde com título, uma frase e o botão.
export function CTA() {
  const user = useUser();

  return (
    <section aria-labelledby="cta-titulo" className="bg-[var(--g-paper)] g-wrap pb-[clamp(64px,7vw,120px)]">
      <Reveal className="g-cut bg-[var(--g-accent)] text-white on-dark px-6 md:px-14 py-14 md:py-20 grid md:grid-cols-12 gap-8 items-center">
        <RevealItem className="md:col-span-8">
          <h2 id="cta-titulo" className="g-head max-w-[14ch]">Comece agora, é grátis</h2>
          <p className="mt-5 g-lead font-medium max-w-[36ch]">
            {user ? "Abra o gerador e faça o próximo documento." : "Crie a conta e faça o primeiro orçamento hoje. Sem cartão."}
          </p>
        </RevealItem>
        <RevealItem className="md:col-span-4 md:justify-self-end">
          <Link to={user ? "/app/gerador" : "/register"} className="g-btn g-btn--paper w-full md:w-auto h-14 px-8 text-lg">
            {user ? "Abrir o gerador" : "Criar conta grátis"}
          </Link>
        </RevealItem>
      </Reveal>
    </section>
  );
}
