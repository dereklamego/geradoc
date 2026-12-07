import { Link } from "react-router-dom";
import { PageShell, Block, Prose } from "@/components/site/PageShell";

const LgpdFeature = () => (
  <PageShell
    title="Adequação à LGPD"
    intro="Como o MestreDocs cumpre a Lei Geral de Proteção de Dados (Lei 13.709/2018)."
    tone="mist"
    cta={false}
  >
    <Block title="O essencial">
      <Prose>
        <ul className="list-disc pl-6 space-y-2">
          <li>Tratamos só os dados necessários para o serviço funcionar, e não os vendemos.</li>
          <li>
            Nos dados dos seus clientes, você é o controlador e o MestreDocs é o operador: guardamos e processamos
            esses dados só para gerar os seus documentos.
          </li>
          <li>Você pode corrigir seus dados pelo perfil e excluir a conta a qualquer momento, com todos os dados dela.</li>
          <li>Senhas guardadas como hash, conexão sempre criptografada e links de e-mail de uso único.</li>
        </ul>
        <p>
          Os detalhes (quais dados, para quê, com quem e por quanto tempo) estão na{" "}
          <Link to="/privacidade">Política de privacidade</Link>.
        </p>
      </Prose>
    </Block>
  </PageShell>
);

export default LgpdFeature;
