import { PageShell, Block, FactList } from "@/components/site/PageShell";

const itens = [
  { title: "Soma do total", text: "O valor do documento é a soma dos serviços adicionados, calculada pelo sistema." },
  { title: "Numeração sequencial", text: "Cada documento recebe o próximo número da sequência da sua conta." },
  { title: "Dados da empresa e do cliente", text: "Os dados do perfil da empresa e do cliente escolhido entram no PDF sem redigitar." },
  { title: "Catálogo de serviços", text: "Os serviços cadastrados trazem o preço padrão já preenchido ao serem adicionados." },
  { title: "Rascunho salvo", text: "O que você preenche no gerador é salvo automaticamente como rascunho." },
  { title: "Histórico", text: "Todo documento gerado fica guardado no histórico geral e na página do cliente." },
];

const AutomacaoFeature = () => (
  <PageShell
    title="O que é automático"
    intro="A automação do MestreDocs está dentro do gerador: ele poupa o trabalho repetitivo de montar cada documento. Não há integrações com outros sistemas, envio automático nem assinatura eletrônica."
    tone="blue"
  >
    <Block title="O gerador faz por você">
      <FactList items={itens} />
    </Block>
  </PageShell>
);

export default AutomacaoFeature;
