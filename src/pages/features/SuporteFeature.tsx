import { PageShell, Block, LinkRow } from "@/components/site/PageShell";

const SuporteFeature = () => (
  <PageShell
    title="Central de suporte"
    intro="A Central de Ajuda responde às dúvidas mais comuns e o passo a passo mostra como gerar um documento. Assinatura, troca de plano e cancelamento são feitos por você, dentro do app."
    tone="blue"
  >
    <Block title="Por onde seguir">
      <LinkRow
        links={[
          { label: "Central de Ajuda", to: "/ajuda" },
          { label: "Passo a passo", to: "/tutoriais" },
        ]}
      />
    </Block>
  </PageShell>
);

export default SuporteFeature;
