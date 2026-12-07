import { Reveal, RevealItem } from "@/components/site/Reveal";

// O que fica na conta, em pontos curtos. Cada um leva a dobra do canto em
// miniatura; a cor do marcador muda por coluna.
const points = [
  { title: "Clientes", text: "Cadastre uma vez. No gerador, o cliente entra com um toque." },
  { title: "Catálogo", text: "Cada serviço com o preço que você cobra, pronto para usar." },
  { title: "Histórico", text: "Todo documento fica guardado, numerado e fácil de achar." },
  { title: "Ficha do cliente", text: "Os documentos feitos para cada cliente e o total, num lugar só." },
  { title: "Sua marca", text: "Logo, cor e dados da empresa no PDF, nos planos pagos." },
  { title: "Relatórios", text: "Faturamento por mês e por tipo de documento, no Empresarial." },
];

const marks = ["bg-[var(--g-accent)]", "bg-[var(--g-navy)]", "bg-[var(--g-leaf)]"];

export function Features() {
  return (
    <section aria-labelledby="conta-titulo" className="bg-[var(--g-mist)] py-[clamp(96px,10vw,176px)] overflow-hidden">
      <div className="g-wrap grid grid-cols-[minmax(0,1fr)] lg:grid-cols-12 gap-x-6 gap-y-12 items-center">
        <Reveal className="lg:col-span-5 -ml-[var(--g-margin)] lg:-ml-[calc(var(--g-margin)+12vw*0.5)] mr-[12vw] lg:mr-0">
          <RevealItem>
            <figure className="g-cut overflow-hidden h-[min(60svh,520px)] lg:h-[78svh] bg-[var(--g-paper)]">
              <img
                src="/img/oficio/obra-fachada-sp.jpg"
                alt="Operário de capacete amarelo na fachada de um prédio alto em São Paulo, visto de cima"
                loading="lazy"
                width={1200}
                height={800}
                className="w-full h-full object-cover object-[62%_50%]"
              />
            </figure>
          </RevealItem>
        </Reveal>

        <Reveal className="lg:col-start-7 lg:col-span-6">
          <RevealItem>
            <h2 id="conta-titulo" className="g-head max-w-[12ch]">Fica tudo na sua conta</h2>
          </RevealItem>
          <div role="list" className="mt-12 md:mt-14 grid sm:grid-cols-2 xl:grid-cols-3 gap-x-10 gap-y-10">
            {points.map((p, i) => (
              <RevealItem key={p.title} role="listitem" className="relative pl-7 sm:pl-0">
                  <h3 className="flex items-center gap-2.5 text-[1.0625rem] tracking-[-0.01em] leading-snug font-extrabold">
                    <span aria-hidden className={`g-dot absolute left-0 top-[0.35em] sm:static ${marks[i % 3]}`} />
                    {p.title}
                  </h3>
                  <p className="mt-2 max-w-[30ch]">{p.text}</p>
              </RevealItem>
            ))}
          </div>
        </Reveal>
      </div>
    </section>
  );
}
