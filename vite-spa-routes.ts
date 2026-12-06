import fs from "fs";
import path from "path";
import type { Plugin } from "vite";

// The Amplify console in use (the new one, "amplifygen3") has no "Rewrites and
// redirects" option, so the host cannot send every path to /index.html.
// Instead, the build writes a copy of index.html at each static route of
// src/App.tsx (dist/login/index.html, ...): a reload or direct link on /login
// finds a real file and React Router takes over. dist/404.html covers the rest,
// such as /app/clientes/:id.
//
// When adding a <Route> in App.tsx, add its path here too: the build fails
// otherwise.
const SPA_ROUTES = [
  "/login",
  "/register",
  "/esqueci-senha",
  "/redefinir-senha",
  "/confirmar-email",
  "/recursos/gerador",
  "/recursos/modelos",
  "/recursos/relatorios",
  "/solucoes",
  "/suporte",
  "/automacao",
  "/ajuda",
  "/tutoriais",
  "/sobre",
  "/contato",
  "/termos",
  "/privacidade",
  "/cookies",
  "/lgpd",
  "/app",
  "/app/relatorios",
  "/app/gerador",
  "/app/clientes",
  "/app/servicos",
  "/app/documentos",
  "/app/perfil",
  "/app/assinatura",
  "/app/pagamento",
  "/admin",
  "/admin/users",
  "/admin/finance",
  "/admin/events",
  "/admin/logs",
];

// Static paths declared in App.tsx, with nested routes prefixed by their parent.
function routesInApp(appFile: string): string[] {
  const declared = new Set<string>();
  let parent = "";
  for (const line of fs.readFileSync(appFile, "utf8").split("\n")) {
    const p = line.match(/path="([^"]+)"/)?.[1];
    if (p?.startsWith("/")) {
      if (p !== "/") declared.add(p);
      // A route not closed on its own line opens a block of nested routes.
      if (!line.includes("/>")) parent = p;
    } else if (p && p !== "*" && !p.includes(":")) {
      declared.add(`${parent}/${p}`);
    }
    if (line.trim() === "</Route>") parent = "";
  }
  return [...declared];
}

export function spaRouteCopies(): Plugin {
  let root = ".";
  let outDir = "dist";
  return {
    name: "spa-route-copies",
    apply: "build",
    configResolved(config) {
      root = config.root;
      outDir = path.resolve(config.root, config.build.outDir);
    },
    buildStart() {
      const missing = routesInApp(path.resolve(root, "src/App.tsx")).filter(
        (r) => !SPA_ROUTES.includes(r),
      );
      if (missing.length) {
        this.error(`Rotas do App.tsx fora de vite-spa-routes.ts: ${missing.join(", ")}`);
      }
    },
    closeBundle() {
      const index = path.join(outDir, "index.html");
      for (const route of SPA_ROUTES) {
        const dir = path.join(outDir, route);
        fs.mkdirSync(dir, { recursive: true });
        fs.copyFileSync(index, path.join(dir, "index.html"));
      }
      fs.copyFileSync(index, path.join(outDir, "404.html"));
    },
  };
}
