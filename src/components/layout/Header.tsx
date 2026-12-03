import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import logoMark from "@/assets/logo-mark.svg";
import { useUser } from "@/store/useAppStore";

const links = [
  { label: "Como funciona", href: "/#como-funciona" },
  { label: "Recursos", href: "/recursos/gerador" },
  { label: "Planos", href: "/#planos" },
  { label: "Ajuda", href: "/ajuda" },
];

// Todas as páginas públicas, para o menu do celular.
const allPages = [
  { label: "Gerador de documentos", href: "/recursos/gerador" },
  { label: "PDF com sua marca", href: "/recursos/modelos" },
  { label: "Histórico e relatórios", href: "/recursos/relatorios" },
  { label: "Para autônomos e pequenas empresas", href: "/solucoes" },
  { label: "Tutoriais", href: "/tutoriais" },
  { label: "Central de ajuda", href: "/ajuda" },
  { label: "Contato", href: "/contato" },
];

type Tone = "green" | "paper";

function NavAnchor({ href, className, children, onClick }: { href: string; className?: string; children: React.ReactNode; onClick?: () => void }) {
  if (href.startsWith("/#")) return <a href={href} className={className} onClick={onClick}>{children}</a>;
  return <Link to={href} className={className} onClick={onClick}>{children}</Link>;
}

export function Header({ tone = "paper" }: { tone?: Tone }) {
  const [open, setOpen] = useState(false);
  const user = useUser();
  const appUrl = user?.role === "admin" ? "/admin" : "/app";
  const location = useLocation();

  useEffect(() => setOpen(false), [location.pathname]);

  const bg = tone === "green" ? "bg-[var(--g-green)]" : "bg-[var(--g-paper)]";

  return (
    <header className={`site ${bg} text-[var(--g-navy)] relative z-40`}>
      <div className="g-wrap flex items-center justify-between h-[72px]">
        <Link to="/" className="flex items-center gap-2.5 font-extrabold text-2xl tracking-tight" aria-label="MestreDocs, página inicial">
          <img src={logoMark} alt="" className="w-10 h-10" />
          MestreDocs
        </Link>

        <nav aria-label="Principal" className="hidden lg:flex items-center gap-8 text-[1.0625rem] font-medium">
          {links.map((l) => (
            <NavAnchor key={l.href} href={l.href} className="g-link">
              {l.label}
            </NavAnchor>
          ))}
        </nav>

        <div className="hidden lg:flex items-center gap-6">
          {user ? (
            <Link to={appUrl} className="g-btn">Abrir o app</Link>
          ) : (
            <>
              <Link to="/login" className="g-link font-medium">Entrar</Link>
              <Link to="/register" className="g-btn">Criar conta grátis</Link>
            </>
          )}
        </div>

        <button
          type="button"
          className="lg:hidden font-extrabold text-lg h-11 px-1"
          aria-expanded={open}
          aria-controls="menu-celular"
          onClick={() => setOpen((v) => !v)}
        >
          {open ? "Fechar" : "Menu"}
        </button>
      </div>

      {open && (
        <nav
          id="menu-celular"
          aria-label="Menu"
          className="lg:hidden absolute left-0 right-0 top-[72px] bg-[var(--g-navy)] text-white g-wrap pt-6 pb-8 on-dark"
        >
          <ul className="space-y-1">
            {[...links.filter((l) => l.href.startsWith("/#")), ...allPages].map((l) => (
              <li key={l.label}>
                <NavAnchor href={l.href} onClick={() => setOpen(false)} className="block py-2 text-2xl font-extrabold tracking-tight">
                  {l.label}
                </NavAnchor>
              </li>
            ))}
          </ul>
          <div className="mt-8 flex flex-col gap-3">
            {user ? (
              <Link to={appUrl} className="g-btn g-btn--green w-full">Abrir o app</Link>
            ) : (
              <>
                <Link to="/register" className="g-btn g-btn--green w-full">Criar conta grátis</Link>
                <Link to="/login" className="g-btn g-btn--paper w-full">Entrar</Link>
              </>
            )}
          </div>
        </nav>
      )}
    </header>
  );
}
