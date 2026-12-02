import { useRef } from "react";
import { Link } from "react-router-dom";
import { motion, useScroll, useTransform } from "framer-motion";
import logoMark from "@/assets/logo-mark.svg";

const menu = [
  { label: "Como funciona", href: "/#como-funciona" },
  { label: "Gerador de documentos", href: "/recursos/gerador" },
  { label: "PDF com sua marca", href: "/recursos/modelos" },
  { label: "Histórico e relatórios", href: "/recursos/relatorios" },
  { label: "Planos", href: "/#planos" },
  { label: "Central de ajuda", href: "/ajuda" },
];

const more = [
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

// Fotos de bancos abertos usadas no site. Mostram o mundo de quem presta
// serviço; nenhuma delas é de cliente do MestreDocs.
const credits = [
  { what: "Eletricista", by: "MTA Capital Construction Mega Projects", lic: "CC BY 2.0", url: "https://commons.wikimedia.org/w/index.php?curid=74529557" },
  { what: "Furadeira e martelo", by: "francisco.j.gonzalez", lic: "CC BY 2.0", url: "https://www.flickr.com/photos/54752966@N06/9755145365" },
  { what: "Encanador", by: "Tomwsulcer", lic: "CC0", url: "https://commons.wikimedia.org/w/index.php?curid=24565327" },
  { what: "Azulejista", by: "Lahoucine Boukhanchouch", lic: "CC BY-SA 4.0", url: "https://commons.wikimedia.org/wiki/File:Tiler.jpg" },
];

function To({ href, className, children }: { href: string; className?: string; children: React.ReactNode }) {
  if (href.startsWith("/#")) return <a href={href} className={className}>{children}</a>;
  return <Link to={href} className={className}>{children}</Link>;
}

export function Footer() {
  const nameRef = useRef<HTMLDivElement>(null);
  const photoRef = useRef<HTMLElement>(null);
  const { scrollYProgress: photoProgress } = useScroll({ target: photoRef, offset: ["start end", "end end"] });
  const photoScale = useTransform(photoProgress, [0, 1], [1.28, 1.12]);
  const { scrollYProgress } = useScroll({ target: nameRef, offset: ["start end", "end end"] });
  const scale = useTransform(scrollYProgress, [0, 1], [0.93, 1]);

  return (
    <footer className="site text-[var(--g-navy)]">
      <div className="grid md:grid-cols-2 md:min-h-[100svh]">
        <figure ref={photoRef} className="relative max-md:h-[50svh] overflow-hidden">
          <motion.img
            style={{ scale: photoScale }}
            src="/img/oficio/azulejista.jpg"
            alt="Azulejista assentando piso com argamassa"
            loading="lazy"
            width={1600}
            height={1067}
            className="absolute inset-0 w-full h-full object-cover object-[40%_50%] origin-[40%_60%]"
          />
        </figure>

        <div className="bg-[var(--g-paper)] g-wrap md:pl-[clamp(32px,6vw,96px)] pt-12 md:pt-20 pb-8 flex flex-col">
          <Link to="/" className="flex items-center gap-2 font-extrabold text-xl tracking-tight" aria-label="MestreDocs, página inicial">
            <img src={logoMark} alt="" className="w-8 h-8" />
            MestreDocs
          </Link>

          <nav aria-label="Rodapé" className="mt-8">
            <ul className="group/menu space-y-1 md:space-y-2">
              {menu.map((m) => (
                <li key={m.href}>
                  <To
                    href={m.href}
                    className="inline-block font-extrabold tracking-[-0.03em] leading-[1.1] text-[8vw] md:text-[clamp(26px,2.6vw,44px)] transition duration-200 group-hover/menu:text-[var(--g-soft)] hover:!text-[var(--g-navy)] hover:translate-x-3 focus-visible:translate-x-3"
                  >
                    {m.label}
                  </To>
                </li>
              ))}
            </ul>
          </nav>

          <div className="mt-14 grid grid-cols-2 gap-6 g-small">
            <ul className="space-y-1.5">
              {more.map((m) => (
                <li key={m.href}><To href={m.href} className="g-link">{m.label}</To></li>
              ))}
            </ul>
            <ul className="space-y-1.5">
              {legal.map((m) => (
                <li key={m.href}><To href={m.href} className="g-link">{m.label}</To></li>
              ))}
            </ul>
          </div>

          <p className="mt-auto pt-12 text-[13px] text-[var(--g-soft)] leading-relaxed">
            © {new Date().getFullYear()} MestreDocs. O recibo gerado não substitui nota fiscal. Fotos:{" "}
            {credits.map((c, i) => (
              <span key={c.url}>
                <a href={c.url} className="underline underline-offset-2" target="_blank" rel="noreferrer">{c.what}</a>, {c.by}, {c.lic}
                {i < credits.length - 1 ? "; " : "."}
              </span>
            ))}
          </p>
        </div>
      </div>

      <div ref={nameRef} className="bg-[var(--g-navy)] text-[var(--g-paper)] overflow-hidden g-wrap pt-16 pb-4">
        <p className="relative z-10 text-white font-medium max-w-[30ch] g-lead">
          Seu próximo orçamento pode sair daqui a dois minutos.
        </p>
        <motion.p
          aria-hidden
          style={{ scale }}
          className="origin-bottom-left font-extrabold whitespace-nowrap text-[22.4vw] leading-[0.8] tracking-[-0.055em] -ml-[0.04em] mt-6"
        >
          MestreDocs
        </motion.p>
      </div>
    </footer>
  );
}
