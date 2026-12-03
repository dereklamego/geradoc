import { Reveal, RevealItem } from "@/components/site/Reveal";

// Dados de exemplo do relatório do plano Empresarial (faturamento por mês, em R$).
const months = [
  { m: "jun", v: 3820 },
  { m: "jul", v: 4410 },
  { m: "ago", v: 3970 },
  { m: "set", v: 5230 },
  { m: "out", v: 6080 },
  { m: "nov", v: 5640 },
];
const max = Math.max(...months.map((x) => x.v));
const brl = (n: number) => n.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });

function RevenueFragment() {
  return (
    <figure data-ui className="h-full w-full bg-[#0d151d] text-white p-6 md:p-10 flex flex-col">
      <figcaption className="text-white/80 g-small">Faturamento por mês, documentos gerados</figcaption>
      <p className="mt-1 font-extrabold text-[clamp(28px,3vw,44px)] tracking-tight g-num">
        {brl(6080)} <span className="text-[var(--g-leaf)] text-[0.5em] align-middle">em outubro, o maior do semestre</span>
      </p>
      <div className="mt-8 flex-1 min-h-[180px] flex items-end gap-3">
        {months.map((x) => (
          <div key={x.m} className="flex-1 flex flex-col items-center gap-2 h-full justify-end">
            <span className="text-[13px] text-white/80 g-num">{(x.v / 1000).toFixed(1).replace(".", ",")} mil</span>
            <div
              className={x.m === "out" ? "w-full bg-[var(--g-leaf)]" : "w-full bg-[#33414e]"}
              style={{ height: `${(x.v / max) * 100}%` }}
            />
            <span className="text-[13px] text-white/80">{x.m}</span>
          </div>
        ))}
      </div>
    </figure>
  );
}

const sheets = [
  {
    name: "Seus clientes",
    text: "Cadastre nome, telefone, CPF ou CNPJ e endereço uma vez. No gerador, o cliente entra com um toque, e a ficha dele mostra cada documento feito para ele e o total.",
    img: "/img/oficio/eletricista.jpg",
    alt: "Eletricista de capacete puxando fios num quadro de distribuição",
  },
  {
    name: "Seu catálogo",
    text: "Cada serviço que você faz, com o preço que você cobra. Puxe do catálogo para o documento e ajuste quantidade e valor quando o serviço pedir.",
    img: "/img/oficio/furadeira.jpg",
    alt: "Furadeira, martelo e uma lata de pregos sobre uma lona numa obra",
  },
  {
    name: "Seu histórico",
    text: "Todo documento gerado fica guardado e numerado, com busca por cliente. Reabra quando quiser: o número continua o mesmo.",
    img: "/img/oficio/encanador.jpg",
    alt: "Encanador apertando uma conexão com duas chaves de grifo",
  },
  {
    name: "Seus números",
    text: "No plano Empresarial, gráficos do faturamento por mês e da divisão entre orçamentos, OS e recibos, calculados a partir dos documentos que você gerou.",
    img: null,
    alt: "",
  },
];

export function Features() {
  return (
    <section aria-labelledby="recursos-titulo" className="bg-[var(--g-paper)] py-[clamp(80px,8.5vw,128px)]">
      <Reveal className="g-wrap mb-16 md:mb-24 grid md:grid-cols-12 gap-6 items-end">
        <RevealItem className="md:col-span-7">
          <h2 id="recursos-titulo" className="g-head">O que fica guardado</h2>
        </RevealItem>
        <RevealItem className="md:col-span-5">
          <p className="max-w-[44ch]">
            O MestreDocs não é só o PDF. Clientes, serviços e documentos ficam na sua conta, prontos para o próximo trabalho.
          </p>
        </RevealItem>
      </Reveal>

      <div className="g-wrap space-y-20 md:space-y-28">
        {sheets.map((s, i) => {
          const flip = i % 2 === 1;
          return (
            <Reveal key={s.name} className="grid md:grid-cols-12 gap-6 md:gap-6 items-center">
              <RevealItem className={`md:col-span-7 ${flip ? "md:order-2" : ""}`}>
                <div className="aspect-[4/3] md:aspect-[16/11] overflow-hidden bg-[var(--g-mist)]">
                  {s.img ? (
                    <img
                      src={s.img}
                      alt={s.alt}
                      loading="lazy"
                      width={1200}
                      height={900}
                      className="w-full h-full object-cover transition-transform duration-700 ease-out hover:scale-[1.03]"
                    />
                  ) : (
                    <RevenueFragment />
                  )}
                </div>
              </RevealItem>
              <RevealItem className={`md:col-span-5 ${flip ? "md:order-1 md:pr-10" : "md:pl-10"}`}>
                <h3 className="text-[clamp(32px,3.2vw,52px)]">{s.name}</h3>
                <p className="mt-5 max-w-[40ch]">{s.text}</p>
              </RevealItem>
            </Reveal>
          );
        })}
      </div>
    </section>
  );
}
