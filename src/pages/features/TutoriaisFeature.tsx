import { PageShell, Block, Steps } from "@/components/site/PageShell";

const passos = [
  {
    title: "Preencha o perfil da empresa",
    text: "Informe nome, CPF/CNPJ, telefone, endereço e cor da marca. Nos planos pagos, envie também a logo.",
  },
  {
    title: "Cadastre clientes e serviços",
    text: "Cadastre os clientes e monte o catálogo de serviços, com preço padrão e, se quiser, meses de garantia padrão.",
  },
  {
    title: "Abra o gerador e escolha o cliente",
    text: "O gerador começa pelo cliente. O documento fica ligado a ele e aparece no histórico dele.",
  },
  { title: "Escolha o tipo de documento", text: "Orçamento, ordem de serviço ou recibo." },
  {
    title: "Adicione os serviços",
    text: "Puxe itens do catálogo e ajuste quantidade e preço. O total é somado automaticamente e o rascunho é salvo enquanto você preenche.",
  },
  {
    title: "Baixe o PDF",
    text: "O documento recebe um número sequencial e fica guardado no histórico, de onde pode ser baixado de novo.",
  },
];

const TutoriaisFeature = () => (
  <PageShell
    title="Passo a passo"
    intro="Como gerar um documento no MestreDocs, do cadastro ao PDF. Por enquanto o guia é este texto: não há vídeos."
    tone="green"
  >
    <Block title="Do cadastro ao PDF">
      <Steps items={passos} />
    </Block>
  </PageShell>
);

export default TutoriaisFeature;
