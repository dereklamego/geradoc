import logoMark from "@/assets/logo-mark.png";
import { CLIENT, COMPANY, docTitle, money, type DocType, type LineItem, type PlanPreview } from "./talao";

interface Props {
  type: DocType;
  items: LineItem[];
  plan: PlanPreview;
  onQty?: (id: string, delta: number) => void;
  className?: string;
}

// Um fragmento do PDF que o MestreDocs gera, montado em HTML com o mesmo
// esqueleto do DocumentPDF: cabeçalho da empresa, título e número,
// cliente, itens, total. data-ui marca a peça como interface do produto.
export function DocumentSheet({ type, items, plan, onQty, className = "" }: Props) {
  const info = docTitle(type);
  const total = items.reduce((s, i) => s + i.qty * i.price, 0);
  const number = String(info.number).padStart(4, "0");
  const branded = plan === "profissional";

  return (
    <article
      data-ui
      aria-label={`${info.title} número ${number}, total ${money(total)}`}
      className={`relative bg-white text-[#15202b] p-6 md:p-9 text-[15px] leading-snug ${className}`}
    >
      <header className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3 pb-5 border-b border-[#dfe6ea]">
        <div className="flex items-start gap-3">
          {branded && (
            <span className="grid place-items-center w-12 h-12 shrink-0 bg-[#15202b] text-white font-extrabold text-lg">
              ER
            </span>
          )}
          <div>
            <p className="font-extrabold text-lg" style={{ color: branded ? "#1e7f45" : "#15202b" }}>
              {COMPANY.name}
            </p>
            <p className="text-[13px] text-[#4b5661]">{COMPANY.doc}</p>
            <p className="text-[13px] text-[#4b5661]">{COMPANY.phone}</p>
          </div>
        </div>
        <div className="ml-auto text-right">
          <p className="font-extrabold text-xl md:text-2xl uppercase tracking-tight">{info.title}</p>
          <p className="text-[13px] text-[#4b5661] g-num">Nº {number}</p>
          <p className="text-[13px] text-[#4b5661] g-num">26/11/2026</p>
        </div>
      </header>

      <section className="py-4">
        <p className="text-[13px] font-medium bg-[#f1f4f6] px-2 py-1 mb-2">Cliente</p>
        <p className="font-medium">{CLIENT.name}</p>
        <p className="text-[13px] text-[#4b5661]">{CLIENT.address} · {CLIENT.phone}</p>
      </section>

      {type === "recibo" && (
        <p className="mb-3 text-[14px]">
          Recebi de {CLIENT.name} a quantia de <strong className="g-num">{money(total)}</strong>, referente aos serviços abaixo.
        </p>
      )}
      {type === "os" && (
        <p className="mb-3 text-[14px]">
          Execução prevista para <span className="g-num">28/11/2026</span>. Situação: aberta.
        </p>
      )}

      <table className="w-full text-[14px] g-num">
        <thead>
          <tr className="text-left border-b border-[#15202b]">
            <th className="font-medium py-1.5">Serviço</th>
            <th className="font-medium py-1.5 text-center w-[96px]">Qtd.</th>
            <th className="font-medium py-1.5 text-right hidden sm:table-cell">Unit.</th>
            <th className="font-medium py-1.5 text-right">Total</th>
          </tr>
        </thead>
        <tbody>
          {items.map((it) => (
            <tr key={it.id} className="border-b border-[#eef2f4]">
              <td className="py-2 pr-2">{it.name}</td>
              <td className="py-2">
                {onQty ? (
                  <span className="flex items-center justify-center gap-1">
                    <button
                      type="button"
                      onClick={() => onQty(it.id, -1)}
                      aria-label={`Diminuir quantidade de ${it.name}`}
                      className="w-7 h-7 grid place-items-center bg-[#edf2f5] hover:bg-[#dfe6ea] active:scale-95 transition"
                    >
                      −
                    </button>
                    <span className="w-6 text-center">{it.qty}</span>
                    <button
                      type="button"
                      onClick={() => onQty(it.id, 1)}
                      aria-label={`Aumentar quantidade de ${it.name}`}
                      className="w-7 h-7 grid place-items-center bg-[#edf2f5] hover:bg-[#dfe6ea] active:scale-95 transition"
                    >
                      +
                    </button>
                  </span>
                ) : (
                  <span className="block text-center">{it.qty}</span>
                )}
              </td>
              <td className="py-2 text-right hidden sm:table-cell">{money(it.price)}</td>
              <td className="py-2 text-right">{money(it.qty * it.price)}</td>
            </tr>
          ))}
          {items.length === 0 && (
            <tr>
              <td colSpan={4} className="py-4 text-[#4b5661]">Adicione um serviço do catálogo.</td>
            </tr>
          )}
        </tbody>
      </table>

      <div className="flex justify-end pt-4">
        <p className="text-right">
          <span className="block text-[13px] text-[#4b5661]">Total</span>
          <span className="block font-extrabold text-3xl g-num">{money(total)}</span>
        </p>
      </div>

      {!branded && (
        <div aria-hidden className="pointer-events-none absolute inset-0 grid place-items-center overflow-hidden">
          <span className="font-extrabold text-[#15202b]/[0.07] text-[64px] -rotate-[24deg] whitespace-nowrap select-none">
            MestreDocs grátis
          </span>
        </div>
      )}
      <footer className="mt-6 flex items-center gap-2 text-[13px] text-[#4b5661]">
        {!branded && <img src={logoMark} alt="" className="w-5 h-5" />}
        {branded ? `${COMPANY.address}` : "Gerado com o plano gratuito do MestreDocs"}
      </footer>
    </article>
  );
}
