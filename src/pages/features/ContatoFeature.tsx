import { PageShell, Block, LinkRow } from "@/components/site/PageShell";

const ContatoFeature = () => (
  <PageShell
    title="Fale conosco"
    intro="Ainda não há um canal de atendimento publicado nesta página. Enquanto isso, a Central de Ajuda responde às dúvidas mais comuns, e a assinatura pode ser alterada ou cancelada dentro do app."
    tone="navy"
  >
    <Block title="Enquanto isso">
      <LinkRow
        links={[
          { label: "Central de Ajuda", to: "/ajuda" },
          { label: "Passo a passo", to: "/tutoriais" },
        ]}
      />
    </Block>
  </PageShell>
);

export default ContatoFeature;
