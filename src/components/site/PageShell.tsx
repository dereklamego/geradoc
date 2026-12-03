import { Link } from "react-router-dom";
import { MotionConfig, motion } from "framer-motion";
import { Header } from "@/components/layout/Header";
import { Footer } from "@/components/layout/Footer";
import { CTA } from "@/components/sections/CTA";
import { Reveal, RevealItem } from "./Reveal";

// Molde das páginas públicas internas (recursos, ajuda, institucional, legal).
// Abre com um campo de cor chapada, título grande à esquerda e a frase que diz
// do que a página trata; o conteúdo vem em blocos sem cards.

export type Tone = "green" | "orange" | "blue" | "navy" | "mist";

const FIELD: Record<Tone, { bg: string; ink: string; btn: string }> = {
  green: { bg: "var(--g-green)", ink: "var(--g-navy)", btn: "g-btn" },
  orange: { bg: "var(--g-orange)", ink: "var(--g-navy)", btn: "g-btn" },
  blue: { bg: "var(--g-blue)", ink: "var(--g-navy)", btn: "g-btn" },
  navy: { bg: "var(--g-navy)", ink: "#ffffff", btn: "g-btn g-btn--green" },
  mist: { bg: "var(--g-mist)", ink: "var(--g-navy)", btn: "g-btn" },
};

interface ShellProps {
  title: string;
  intro: React.ReactNode;
  tone?: Tone;
  action?: { label: string; to: string };
  /** Mostra a seção final com a pergunta e os dois botões. */
  cta?: boolean;
  children?: React.ReactNode;
}

export function PageShell({ title, intro, tone = "green", action, cta = true, children }: ShellProps) {
  const f = FIELD[tone];
  return (
    <MotionConfig reducedMotion="user">
      <div className="site min-h-screen bg-[var(--g-paper)] text-[var(--g-navy)]">
        <Header />
        <main>
          <section style={{ background: f.bg, color: f.ink }} className={tone === "navy" ? "on-dark" : undefined}>
            <div className="g-wrap pt-[clamp(64px,9vw,140px)] pb-[clamp(56px,6vw,96px)] grid lg:grid-cols-12 gap-8 items-end">
              <motion.h1
                initial={{ opacity: 0, y: 32 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1] }}
                className="lg:col-span-7 text-[clamp(3rem,1.4rem+6.4vw,8rem)] leading-[0.9] tracking-[-0.045em] text-balance"
              >
                {title}
              </motion.h1>
              <motion.div
                initial={{ opacity: 0, y: 24 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.7, delay: 0.12, ease: [0.22, 1, 0.36, 1] }}
                className="lg:col-span-5"
              >
                <div className="g-lead font-medium max-w-[38ch]">{intro}</div>
                {action && (
                  <Link to={action.to} className={`${f.btn} mt-6 w-full sm:w-auto`}>
                    {action.label}
                  </Link>
                )}
              </motion.div>
            </div>
          </section>
          {children}
          {cta && <CTA />}
        </main>
        <Footer />
      </div>
    </MotionConfig>
  );
}

/** Seção com título à esquerda e conteúdo à direita. */
export function Block({
  title,
  intro,
  tone = "paper",
  children,
  id,
}: {
  title: string;
  intro?: React.ReactNode;
  tone?: "paper" | "mist";
  children?: React.ReactNode;
  id?: string;
}) {
  return (
    <section id={id} className={tone === "mist" ? "bg-[var(--g-mist)]" : "bg-[var(--g-paper)]"}>
      <Reveal className="g-wrap py-[clamp(72px,8vw,120px)] grid lg:grid-cols-12 gap-x-6 gap-y-10">
        <RevealItem className="lg:col-span-4">
          <h2 className="text-[clamp(2.25rem,1.4rem+3vw,4rem)] max-w-[14ch]">{title}</h2>
          {intro && <div className="mt-5 max-w-[36ch]">{intro}</div>}
        </RevealItem>
        <RevealItem className="lg:col-span-8">{children}</RevealItem>
      </Reveal>
    </section>
  );
}

/** Lista grande e simples: cada item com nome e texto, separados por espaço. */
export function FactList({ items }: { items: { title: string; text: React.ReactNode }[] }) {
  return (
    <dl className="grid md:grid-cols-2 gap-x-10 gap-y-10">
      {items.map((it) => (
        <div key={it.title}>
          <dt className="g-lead font-extrabold tracking-tight">{it.title}</dt>
          <dd className="mt-2 max-w-[46ch]">{it.text}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Passos de verdade (ordem importa): lista ordenada com blocos de cor. */
export function Steps({ items }: { items: { title: string; text: React.ReactNode }[] }) {
  const colors = ["var(--g-green)", "var(--g-orange)", "var(--g-blue)", "var(--g-mist)"];
  return (
    <ol className="space-y-[6px]">
      {items.map((it, i) => (
        <li key={it.title} className="p-6 md:p-8 grid md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-3 md:gap-8" style={{ background: colors[i % colors.length] }}>
          <span className="g-lead font-extrabold tracking-tight">{it.title}</span>
          <span className="max-w-[52ch]">{it.text}</span>
        </li>
      ))}
    </ol>
  );
}

/** Texto corrido (páginas legais). */
export function Prose({ children }: { children: React.ReactNode }) {
  return <div className="max-w-[68ch] space-y-5 [&_h2]:text-[length:var(--g-lead)] [&_h2]:leading-tight [&_h2]:font-extrabold [&_h2]:mt-10 [&_a]:underline">{children}</div>;
}

/** Linha de links grandes para outras páginas. */
export function LinkRow({ links }: { links: { label: string; to: string }[] }) {
  return (
    <ul className="flex flex-col gap-2">
      {links.map((l) => (
        <li key={l.to}>
          <Link to={l.to} className="inline-block font-extrabold tracking-[-0.03em] text-[clamp(28px,3vw,44px)] leading-tight transition-transform duration-200 hover:translate-x-2 g-link">
            {l.label}
          </Link>
        </li>
      ))}
    </ul>
  );
}
