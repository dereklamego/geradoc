import { PageShell, Block, FactList } from "@/components/site/PageShell";

const ModelosFeature = () => (
  <PageShell
    title="PDF com a sua marca"
    intro="Um layout único para orçamento, ordem de serviço e recibo, preenchido com os dados da sua empresa."
    tone="orange"
    action={{ label: "Criar conta gratuita", to: "/register" }}
  >
    <Block
      title="Cadastre uma vez"
      intro="E use em todo documento. No perfil da empresa você informa nome, CPF/CNPJ, telefone, endereço, logo e cor da marca. Esses dados entram no cabeçalho de cada PDF, sem preencher de novo."
    >
      <ul className="g-lead font-medium space-y-4 max-w-[46ch]">
        <li>Nome, CPF/CNPJ, telefone e endereço da empresa no cabeçalho</li>
        <li>Cor da marca aplicada aos destaques do documento</li>
        <li>Logo da empresa nos planos Profissional e Empresarial</li>
        <li>Número sequencial em cada documento</li>
      </ul>
    </Block>
    <Block title="O que muda por plano" tone="mist">
      <FactList
        items={[
          {
            title: "Plano gratuito",
            text: "O PDF sai com marca d'água do MestreDocs e sem a logo da empresa. Os dados da empresa e do cliente aparecem normalmente.",
          },
          {
            title: "Planos pagos",
            text: "Nos planos Profissional e Empresarial o PDF sai sem marca d'água e com a logo que você enviou no perfil.",
          },
          {
            title: "Um layout só",
            text: "Os três tipos de documento usam o mesmo layout. Não há modelos por segmento nem editor de layout: o que muda é a sua marca e o conteúdo.",
          },
        ]}
      />
    </Block>
  </PageShell>
);

export default ModelosFeature;
