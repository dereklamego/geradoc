import { PageShell, Block, FactList } from "@/components/site/PageShell";

const perguntas = [
  {
    title: "Que documentos o MestreDocs gera?",
    text: "Orçamento, ordem de serviço e recibo, em PDF. O MestreDocs não gera contratos nem nota fiscal.",
  },
  {
    title: "O recibo vale como nota fiscal?",
    text: "Não. O recibo é um comprovante simples de pagamento e não substitui a nota fiscal quando ela for obrigatória.",
  },
  {
    title: "Como funciona o limite de documentos?",
    text: "O limite é mensal e depende do plano: 5 documentos no Gratuito, 30 no Profissional e ilimitado no Empresarial.",
  },
  {
    title: "O que muda no PDF do plano gratuito?",
    text: "O PDF sai com marca d'água do MestreDocs e sem a logo da empresa. Nos planos pagos a marca d'água some e a logo aparece.",
  },
  {
    title: "Como coloco os dados da minha empresa no documento?",
    text: "No perfil, dentro do app, você informa nome, CPF/CNPJ, telefone, endereço, logo e cor da marca. Esses dados passam a sair em todo PDF.",
  },
  {
    title: "Como assino, troco de plano ou cancelo?",
    text: "Pela tela de assinatura, dentro do app. O pagamento é por cartão, e a troca de plano e o cancelamento são feitos por você, sem precisar falar com ninguém.",
  },
  {
    title: "Onde ficam os documentos que já gerei?",
    text: "No histórico de documentos, que tem busca, e na página de cada cliente, que lista os documentos gerados para ele.",
  },
  {
    title: "O MestreDocs envia o documento ou coleta assinatura?",
    text: "Não. Você baixa o PDF e envia ao seu cliente pelo canal que preferir. Não há envio automático nem assinatura eletrônica.",
  },
];

const AjudaFeature = () => (
  <PageShell title="Central de ajuda" intro="Respostas diretas para as dúvidas mais comuns sobre o MestreDocs." tone="orange">
    <Block title="Dúvidas comuns">
      <FactList items={perguntas} />
    </Block>
  </PageShell>
);

export default AjudaFeature;
