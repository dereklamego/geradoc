import { PageShell, Block, FactList } from "@/components/site/PageShell";

const SolucoesFeature = () => (
  <PageShell
    title="Autônomos e pequenas empresas"
    intro="O MestreDocs serve a quem presta serviço e precisa entregar orçamento, ordem de serviço e recibo organizados, sem montar o documento do zero a cada vez."
    tone="green"
  >
    <Block title="Para quem serve">
      <FactList
        items={[
          {
            title: "Para autônomos",
            text: "Cadastre seus clientes e serviços uma vez e gere o documento em 4 passos. O plano Gratuito inclui 5 documentos por mês; o Profissional, 30 por mês, com a sua logo e sem marca d'água.",
          },
          {
            title: "Para pequenas empresas",
            text: "O PDF sai com nome, CNPJ, endereço, logo e cor da empresa. O plano Empresarial não tem limite mensal de documentos e inclui relatórios visuais. Cada conta tem um único usuário.",
          },
        ]}
      />
    </Block>
  </PageShell>
);

export default SolucoesFeature;
