import { PageShell, Block, FactList } from "@/components/site/PageShell";

const SobreFeature = () => (
  <PageShell
    title="Sobre o MestreDocs"
    intro="O MestreDocs é um serviço online brasileiro para prestadores de serviço autônomos e pequenas empresas gerarem orçamento, ordem de serviço e recibo em PDF, com os dados e a marca da própria empresa."
    tone="blue"
  >
    <Block title="O que é e o que não é">
      <FactList
        items={[
          {
            title: "O que o MestreDocs é",
            text: "Um gerador de documentos comerciais com cadastro de clientes, catálogo de serviços e histórico do que foi gerado.",
          },
          {
            title: "O que o MestreDocs não é",
            text: "Não é emissor de nota fiscal, não gera contratos, não faz assinatura eletrônica e não é um sistema de gestão completo.",
          },
        ]}
      />
    </Block>
  </PageShell>
);

export default SobreFeature;
