import { Link } from "react-router-dom";
import { useUser } from "@/store/useAppStore";
import logoMark from "@/assets/logo-mark.svg";

const menu = [
  { label: "Como funciona", href: "/#como-funciona" },
  { label: "Gerador de documentos", href: "/recursos/gerador" },
  { label: "PDF com sua marca", href: "/recursos/modelos" },
  { label: "Histórico e relatórios", href: "/recursos/relatorios" },
  { label: "Planos", href: "/#planos" },
];

const more = [
  { label: "Central de ajuda", href: "/ajuda" },
  { label: "Tutoriais", href: "/tutoriais" },
  { label: "Para autônomos", href: "/solucoes" },
  { label: "Sobre", href: "/sobre" },
  { label: "Contato", href: "/contato" },
];

const legal = [
  { label: "Termos de uso", href: "/termos" },
  { label: "Privacidade", href: "/privacidade" },
  { label: "Cookies", href: "/cookies" },
  { label: "LGPD", href: "/lgpd" },
];

// Fotos de acervos abertos usadas no site. Mostram quem presta serviço no
// Brasil; nenhuma delas é de cliente do MestreDocs.
const credits = [
  { what: "Eletricista instalando luminária", by: "Ministério do Desenvolvimento Social", lic: "CC BY-SA 2.0", url: "https://commons.wikimedia.org/w/index.php?curid=67148844" },
  { what: "Trabalhador de uniforme laranja", by: "Ministério do Desenvolvimento Social", lic: "CC BY-SA 2.0", url: "https://commons.wikimedia.org/w/index.php?curid=67148828" },
  { what: "Operário no elevador da obra", by: "Zé Carlos Barretta", lic: "CC BY 2.0", url: "https://commons.wikimedia.org/wiki/File:By_Carlos_Barretta_stk_002093_(11174432855).jpg" },
  { what: "Operário na fachada", by: "Zé Carlos Barretta", lic: "CC BY 2.0", url: "https://commons.wikimedia.org/wiki/File:By_Carlos_Barretta_stk_002091_(11174502134).jpg" },
  { what: "Eletricista em Araxá", by: "Andrevruas", lic: "CC BY 3.0", url: "https://commons.wikimedia.org/w/index.php?curid=8040125" },
];

function To({ href, className, children }: { href: string; className?: string; children: React.ReactNode }) {
  if (href.startsWith("/#")) return <a href={href} className={className}>{children}</a>;
  return <Link to={href} className={className}>{children}</Link>;
}

export function Footer() {
  const user = useUser();

  return (
    <footer className="site bg-[var(--g-navy)] text-white on-dark">
      <div className="g-wrap pt-16 md:pt-20 pb-8">
        <div className="grid grid-cols-2 md:grid-cols-12 gap-x-6 gap-y-10">
          <div className="col-span-2 md:col-span-4">
            <Link to="/" className="inline-flex items-center gap-2.5 font-extrabold text-2xl tracking-tight" aria-label="MestreDocs, página inicial">
              <img src={logoMark} alt="" className="w-10 h-10 bg-white p-1" />
              MestreDocs
            </Link>
            <p className="mt-5 max-w-[34ch] text-white/85">
              Orçamento, ordem de serviço e recibo em PDF para quem vive de serviço.
            </p>
            <Link to={user ? "/app" : "/register"} className="g-btn g-btn--green mt-6">
              {user ? "Abrir o app" : "Criar conta grátis"}
            </Link>
          </div>

          <nav aria-label="Produto" className="md:col-start-6 md:col-span-3">
            <h2 className="text-[15px] font-extrabold tracking-normal">Produto</h2>
            <ul className="mt-4 space-y-2.5 text-[15px] text-white/85">
              {menu.map((m) => (
                <li key={m.href}><To href={m.href} className="g-link">{m.label}</To></li>
              ))}
            </ul>
          </nav>
          <nav aria-label="Ajuda" className="md:col-span-2">
            <h2 className="text-[15px] font-extrabold tracking-normal">Ajuda</h2>
            <ul className="mt-4 space-y-2.5 text-[15px] text-white/85">
              {more.map((m) => (
                <li key={m.href}><To href={m.href} className="g-link">{m.label}</To></li>
              ))}
            </ul>
          </nav>
          <nav aria-label="Legal" className="md:col-span-2">
            <h2 className="text-[15px] font-extrabold tracking-normal">Legal</h2>
            <ul className="mt-4 space-y-2.5 text-[15px] text-white/85">
              {legal.map((m) => (
                <li key={m.href}><To href={m.href} className="g-link">{m.label}</To></li>
              ))}
            </ul>
          </nav>
        </div>

        <div className="mt-16 pt-8 bg-[var(--g-navy)] text-[13px] text-white/70 leading-relaxed space-y-2">
          <p>© {new Date().getFullYear()} MestreDocs. O recibo gerado não substitui nota fiscal.</p>
          <p>
            Fotos:{" "}
            {credits.map((c, i) => (
              <span key={c.url}>
                <a href={c.url} className="underline underline-offset-2" target="_blank" rel="noreferrer">{c.what}</a>, {c.by}, {c.lic}
                {i < credits.length - 1 ? "; " : "."}
              </span>
            ))}
          </p>
        </div>
      </div>
    </footer>
  );
}
