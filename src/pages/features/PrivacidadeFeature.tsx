import { Link } from "react-router-dom";
import { PageShell, Block, Prose } from "@/components/site/PageShell";

// Versão aceita no cadastro: mantenha igual a TERMS_VERSION em backend/src/shared/legal.ts.
const VERSAO = "6 de dezembro de 2026";

const PrivacidadeFeature = () => (
  <PageShell
    title="Política de privacidade"
    intro={`Como o MestreDocs trata os seus dados. Versão de ${VERSAO}.`}
    tone="mist"
    cta={false}
  >
    <Block title="Resumo">
      <Prose>
        <p>
          Usamos os seus dados só para fazer o MestreDocs funcionar: manter a sua conta, gerar os seus documentos,
          cobrar a assinatura e mandar avisos sobre a conta. Não vendemos dados e não usamos ferramentas de anúncio
          ou de rastreamento.
        </p>
      </Prose>
    </Block>

    <Block title="Quais dados tratamos" tone="mist">
      <Prose>
        <h2>Dados da sua conta</h2>
        <p>
          Nome, e-mail e senha. A senha é guardada de forma irreversível (hash Argon2): nem nós conseguimos lê-la.
          Registramos também a data em que você aceitou esta política e se o seu e-mail foi confirmado.
        </p>
        <h2>Dados da sua empresa</h2>
        <p>
          O que você preenche no perfil para sair no cabeçalho dos documentos: nome da empresa, CPF ou CNPJ, telefone,
          endereço, logotipo e cor da marca.
        </p>
        <h2>Dados dos seus clientes</h2>
        <p>
          Os clientes, serviços e documentos que você cadastra, que podem incluir nome, CPF ou CNPJ, telefone e
          endereço de terceiros. Nesses dados, você é o controlador, responsável por ter uma base legal para usá-los,
          e o MestreDocs atua como operador: só os guarda e processa para gerar os seus documentos.
        </p>
        <h2>Pagamento</h2>
        <p>
          A assinatura é cobrada pela Stripe. Os dados do cartão são digitados e guardados pela Stripe; o MestreDocs
          não recebe nem armazena o número do cartão. Guardamos o plano, o status da assinatura e as datas de cobrança.
        </p>
        <h2>Dados técnicos</h2>
        <p>
          Endereço IP e dados da requisição, nos registros do servidor e no controle de tentativas (contra abuso e
          ataques de senha). Esses registros são temporários.
        </p>
      </Prose>
    </Block>

    <Block title="Para que usamos">
      <Prose>
        <ul className="list-disc pl-6 space-y-2">
          <li>Criar e manter a sua conta, e permitir que você entre nela (execução do contrato).</li>
          <li>Gerar os documentos em PDF com os dados que você informou (execução do contrato).</li>
          <li>Cobrar a assinatura e emitir comprovantes (execução do contrato e obrigação legal).</li>
          <li>
            Mandar e-mails sobre a conta: confirmação de e-mail, redefinição de senha, cobranças e mudanças de plano.
            Não mandamos propaganda.
          </li>
          <li>Proteger a plataforma contra robôs, fraude e acesso indevido (legítimo interesse).</li>
        </ul>
      </Prose>
    </Block>

    <Block title="Com quem compartilhamos" tone="mist">
      <Prose>
        <p>Só com os fornecedores necessários para o serviço funcionar, cada um para a sua finalidade:</p>
        <ul className="list-disc pl-6 space-y-2">
          <li><strong>Amazon Web Services (AWS)</strong>: hospedagem do site e da aplicação.</li>
          <li><strong>Neon</strong>: banco de dados.</li>
          <li><strong>Stripe</strong>: pagamentos.</li>
          <li><strong>Resend</strong>: envio dos e-mails da conta.</li>
          <li><strong>Cloudflare</strong>: verificação anti-robô no cadastro (Turnstile).</li>
          <li><strong>Google</strong>: só se você escolher entrar com a sua conta Google.</li>
        </ul>
        <p>
          Alguns desses fornecedores guardam dados fora do Brasil, com as garantias previstas na LGPD. Também podemos
          entregar dados quando uma lei ou ordem judicial exigir.
        </p>
      </Prose>
    </Block>

    <Block title="Cookies e armazenamento no navegador">
      <Prose>
        <p>
          Usamos um único cookie, essencial, que mantém você conectado por até 7 dias. Ele não pode ser lido por
          scripts da página e não serve para rastreamento. O navegador também guarda localmente um resumo da sua
          conta (nome, e-mail e plano) para a tela abrir mais rápido; ele é apagado quando você sai.
        </p>
      </Prose>
    </Block>

    <Block title="Por quanto tempo guardamos" tone="mist">
      <Prose>
        <p>
          Enquanto a sua conta existir. Quando você exclui a conta, apagamos os dados dela na hora: perfil, clientes,
          serviços e documentos. As faturas já pagas continuam registradas na Stripe, porque a lei fiscal exige.
        </p>
      </Prose>
    </Block>

    <Block title="Seus direitos">
      <Prose>
        <p>Pela LGPD, você pode, entre outros direitos:</p>
        <ul className="list-disc pl-6 space-y-2">
          <li>confirmar se tratamos seus dados e acessá-los;</li>
          <li>corrigir dados incompletos ou errados, inclusive pelo próprio perfil;</li>
          <li>pedir a exclusão dos dados: você mesmo pode excluir a conta em Perfil &gt; Segurança da conta;</li>
          <li>saber com quem compartilhamos os dados;</li>
          <li>revogar o consentimento, quando for essa a base do tratamento.</li>
        </ul>
        <p>
          Para os demais pedidos, use o canal indicado na página de <Link to="/contato">Contato</Link>.
        </p>
      </Prose>
    </Block>

    <Block title="Segurança" tone="mist">
      <Prose>
        <p>
          A comunicação é sempre criptografada (HTTPS), as senhas são guardadas como hash, os links enviados por
          e-mail valem uma vez só e por tempo limitado, e a troca de senha encerra as sessões abertas em outros
          aparelhos. Mesmo assim, nenhum sistema é totalmente imune: use uma senha que você não use em outros sites.
        </p>
      </Prose>
    </Block>

    <Block title="Mudanças nesta política">
      <Prose>
        <p>
          Quando esta política mudar, atualizamos a data no topo da página e, se a mudança for relevante, avisamos
          por e-mail.
        </p>
      </Prose>
    </Block>
  </PageShell>
);

export default PrivacidadeFeature;
