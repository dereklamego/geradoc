import { PageShell, Block, FactList } from "@/components/site/PageShell";

const itens = [
  {
    title: "Começa pelo cliente",
    text: "Você escolhe um cliente do seu cadastro antes de montar o documento. Assim, cada documento fica ligado a um cliente e aparece no histórico dele.",
  },
  {
    title: "Cálculo automático",
    text: "Adicione itens do seu catálogo de serviços, com o preço padrão já preenchido, e ajuste quantidade e valor. O total é a soma dos itens, calculada pelo sistema.",
  },
  {
    title: "Três tipos de documento",
    text: "Orçamento, ordem de serviço (OS) e recibo saem do mesmo fluxo, com o mesmo layout. O MestreDocs não gera contratos.",
  },
  {
    title: "Numeração sequencial",
    text: "Cada documento recebe um número em sequência dentro da sua conta. O número fica gravado e é o mesmo sempre que você reabrir o documento.",
  },
  {
    title: "Rascunho salvo",
    text: "O que você preenche no gerador é salvo automaticamente como rascunho, para continuar de onde parou.",
  },
  {
    title: "Recibo não é nota fiscal",
    text: "O recibo gerado é um comprovante simples de pagamento. Ele não é nota fiscal e não substitui a emissão de NF quando ela for obrigatória.",
  },
];

const GeradorFeature = () => (
  <PageShell
    title="Orçamento, OS e recibo"
    intro="Um gerador com passo a passo de 4 etapas: cliente, tipo de documento, serviços e PDF. No fim, você baixa o documento numerado e com os dados da sua empresa."
    tone="green"
    action={{ label: "Começar no plano gratuito", to: "/register" }}
  >
    <Block title="O que o gerador faz">
      <FactList items={itens} />
    </Block>
  </PageShell>
);

export default GeradorFeature;
