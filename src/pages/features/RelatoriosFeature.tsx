import { PageShell, Block, FactList } from "@/components/site/PageShell";

const RelatoriosFeature = () => (
  <PageShell
    title="Histórico e relatórios"
    intro="Tudo que você gera fica guardado: no histórico geral, com busca, e na página de cada cliente. No plano Empresarial há também relatórios visuais."
    tone="navy"
    action={{ label: "Criar conta gratuita", to: "/register" }}
  >
    <Block title="Histórico por cliente">
      <p className="g-lead max-w-[52ch]">
        Cada cliente cadastrado tem uma página com a lista dos documentos gerados para ele (orçamentos, ordens de serviço e
        recibos) e o valor total. É uma lista de documentos, não um CRM.
      </p>
    </Block>
    <Block title="Histórico com busca" tone="mist">
      <p className="g-lead max-w-[52ch]">
        Todos os documentos gerados ficam em uma lista única, com busca. Você pode abrir um documento antigo e baixar o PDF de
        novo, com o mesmo número.
      </p>
    </Block>
    <Block
      title="Relatórios visuais"
      intro="Dois gráficos calculados a partir dos seus documentos. Disponível apenas no plano Empresarial."
    >
      <FactList
        items={[
          { title: "Tendência de faturamento", text: "O faturamento ao longo do tempo." },
          { title: "Distribuição por tipo", text: "Como os documentos se dividem por tipo de documento." },
        ]}
      />
    </Block>
    <Block title="Sobre garantia" tone="mist">
      <p className="g-lead max-w-[52ch]">
        No catálogo de serviços você pode registrar os meses de garantia padrão de cada serviço. É um campo informativo: o
        MestreDocs não acompanha prazos nem avisa quando uma garantia está para vencer.
      </p>
    </Block>
  </PageShell>
);

export default RelatoriosFeature;
