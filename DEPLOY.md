# Deploy do MestreDocs: o que falta, em ordem

Tudo o que precisa ser **criado ou configurado por você** para colocar o MestreDocs no ar, nos ambientes de **dev** e **prod**. O código já está pronto para o deploy; o que sobra são contas, domínio, chaves e cliques em painéis.

Atualizado em 2026-12-06.

## Situação atual

**Pronto:**

- Conta AWS pessoal `416113247428` ("Hello World", alias `dereklamego`), usuário IAM `dereklamego` e perfil `mestredocs` na CLI. A conta já está no **Paid plan**, com limite de gasto de US$ 20 por mês.
- **Região do deploy: `us-east-2` (Ohio).** É a região do projeto na AWS. As outras regiões são bloqueadas pela SCP da organização (veja o histórico, em 2026-12-02).
- Alerta de custo `mestredocs-mensal` (US$ 5 por mês).
- Domínio `mestredocs.com.br` registrado e com DNS delegado ao Route 53.
- Certificado `mestredocs.com.br` + `*.mestredocs.com.br` emitido no ACM em **us-east-2**, usado pela API.
- Neon: projeto `mestredocs` (`hidden-glitter-93797556`) em us-east-1, com as branches `production` e `development`. As migrations foram aplicadas nas duas e testadas. Ohio e Virginia ficam a ~12 ms de distância, o que não pesa.
- **API de dev no ar:** `https://api-dev.mestredocs.com.br` (stack `mestredocs-backend-dev`, us-east-2).
- **Site de dev no ar:** `https://dev.mestredocs.com.br`, servido pelo app `mestredoc` do Amplify novo (`https://mestredoc.amplify.app`), com `VITE_API_URL` apontando para a API de dev. Cadastro e login testados.
- Role OIDC `mestredocs-github-deploy`, criada pela stack `mestredocs-github-oidc` em us-east-2.
- GitHub: branch `develop` criada e Environments `development` e `production` criados, cada um aceitando só a sua branch.
- Nos dois Environments:
  - secrets `DATABASE_URL`, `DIRECT_URL`, `JWT_SECRET` e `SERVERLESS_ACCESS_KEY`;
  - variáveis `AWS_ACCOUNT_ID`, `AWS_DEPLOY_ROLE_ARN`, `FRONTEND_URL`, `API_DOMAIN`, `COOKIE_DOMAIN` e `EMAIL_FROM`.
- Só no `development`: as chaves de teste do Stripe (`STRIPE_SECRET_KEY` e `STRIPE_PUBLIC_KEY`) e o `STRIPE_WEBHOOK_SECRET` do destino `mestredocs-dev` (sandbox "GeraDoc - DEV").
- **E-mails (Resend):** domínio `mestredocs.com.br` verificado (região São Paulo), com DKIM, SPF e DMARC no Route 53. O `RESEND_API_KEY` de dev (chave `mestredocs-dev`, só envio) está gravado no `development`, e os e-mails chegam de verdade.
- **Fluxo de assinatura testado em dev** com navegador headless: compra, upgrade, downgrade agendado, cancelar a mudança, cancelar a assinatura e manter assinatura.

**Próximos passos, em ordem:**

1. **Cadastro seguro (branch `feat/cadastro-seguro`):** abrir o PR, fazer o merge e, depois do deploy de dev, testar num navegador normal em `https://dev.mestredocs.com.br/register` (o headless é barrado pelo anti-robô):
   - o cadastro exige o aceite dos termos e manda o e-mail de boas-vindas com o botão "Confirmar meu e-mail";
   - o link confirma o e-mail e o aviso amarelo some do painel;
   - "Esqueceu a senha?" manda o link, e a troca de senha e a exclusão de conta funcionam pelo Perfil.
2. **Painel da Stripe (sandbox; repetir no live):**
   - Billing → recuperação de receita: depois de todas as novas tentativas, a assinatura tem que ficar **cancelada** ou **não paga**. Se ficar "vencida" (`past_due`), o inadimplente mantém o plano pago.
   - Billing → Customer portal: deixar só troca de cartão, faturas e cancelamento, e **desligar a troca de plano**. Senão o usuário troca de plano pelo portal, sem a confirmação nem o downgrade agendado do app.
   - Renomear a conta de "GeraDoc" para MestreDocs (passo 5.1). O nome antigo ainda aparece no checkout ("Área restrita de GeraDoc") e na página da fatura.
3. Configurar o Google (passo 7), se quiser login com Google.
4. Para prod:
   - as chaves live do Stripe, o webhook live e os 6 `STRIPE_PRICE_*` (passo 5.3);
   - o `RESEND_API_KEY` de prod (chave `mestredocs-prod`) no Environment `production`;
   - no Amplify, um segundo ambiente para a `main`, com o domínio `mestredocs.com.br` (e `www` redirecionando para ele) e `VITE_API_URL` = `https://api.mestredocs.com.br/api`.
5. Segurança: ativar MFA no root e no usuário `dereklamego`.
6. Opcional (proposto, ainda não feito):
   - recarregar `/app/clientes/:id` dá 404, porque o host não usa o `404.html` (navegar pelo app funciona). Correção possível: trocar a rota por `/app/clientes?id=...`;
   - fazer o build do frontend **falhar** quando `VITE_API_URL` não estiver definida em produção, em vez de cair em `localhost`;
   - colocar a troca de plano feita pelo admin sob o mesmo lock por usuário do webhook;
   - atualizar as GitHub Actions que ainda usam Node 20.
7. Limpeza:
    - apagar no Neon o projeto antigo `fragrant-snow-73713660`;
    - opcionalmente, apagar o certificado antigo em us-east-1 (`527cd2fd-...`), que não é mais usado;
    - apagar a branch `revert-2-feature/redesign-site` no GitHub, se o revert não foi de propósito.

Para gravar um secret sem que o valor apareça no chat, use o `gh` logado na conta pessoal. O comando pede o valor no terminal:

```bash
gh auth switch --user dereklamego
gh secret set NOME --env development -R dereklamego/geradoc
gh auth switch --user dereklamego-tld   # volta para a conta da empresa
```

## Histórico

Registro do que foi feito, do mais recente para o mais antigo.

**2026-12-06**

- **Cadastro seguro (branch `feat/cadastro-seguro`, ainda sem PR):**
  - **Confirmação de e-mail:** o e-mail de boas-vindas traz um link de uso único (vale 7 dias). Sem confirmar, a pessoa usa o app normalmente, vê um aviso no painel e não consegue assinar plano (o checkout responde 403 `EMAIL_NOT_VERIFIED`). Não há botão de reenviar; redefinir a senha pelo e-mail também confirma o endereço.
  - **Esqueci a senha:** telas `/esqueci-senha` e `/redefinir-senha`. Link de uso único que vale 1 hora, guardado só como hash; um pedido novo invalida o anterior; a resposta é a mesma exista ou não a conta; limite de 3 pedidos por hora por e-mail.
  - **Troca de senha logado** (Perfil → Segurança da conta), pedindo a senha atual. A troca e a redefinição encerram as outras sessões e mandam o e-mail "Sua senha foi alterada".
  - **Sessões:** o token leva uma versão (`sessionVersion`); trocar a senha ou usar "Sair de todos os aparelhos" encerra todas as sessões abertas. Conta apagada também derruba a sessão na hora.
  - **Excluir conta** (Perfil), com a senha: cancela a assinatura na Stripe (exclui o cliente) antes de apagar os dados; se a Stripe não responder, nada é apagado. Manda o e-mail "Sua conta foi excluída".
  - **Dados do cadastro:** e-mail guardado em minúsculas e sem espaços, nome obrigatório (2 a 100 caracteres), senha de 6 a 128 caracteres, e-mail repetido responde 409 com mensagem clara (antes era erro 500).
  - **Aceite dos termos:** caixa obrigatória no cadastro; data e versão (`2026-12-06`) gravadas no usuário.
  - **Política de privacidade** escrita em `/privacidade` e resumo em `/lgpd`, para você revisar.
  - Migration `20261206120000_account_security` (colunas novas em `User` e tabela `AuthToken`).
  - Conferido: 83 testes do backend com Postgres (18 novos para esses fluxos) e teste de ponta a ponta local com navegador headless (21 verificações, do cadastro à exclusão).

- **Planos sem promessas que o produto não cumpre:** a tela de assinatura deixou de listar "Modelos básicos", "Todos os modelos", "Múltiplos usuários", "Suporte prioritário" e "Gerente de conta dedicado". O Empresarial passa a mostrar "Personalização de logo", que já tinha. O campo `premiumTemplates`, que nada usava, saiu dos limites do front e do back, e o aviso de downgrade compara "Relatórios" no lugar de "Modelos premium".
- PRs #11 (cabeçalho dos e-mails), #13 (anti-robô) e #14 (planos sem promessas) mergeados em `develop`; deploy de dev ok.
- **Banco de dev zerado:** as 8 contas (testes e as suas) foram apagadas com todos os dados ligados a elas. Os 5 clientes delas no sandbox da Stripe foram excluídos, o que cancelou as assinaturas de teste; os webhooks de cancelamento responderam 200. Para usar dev de novo, é preciso criar conta nova.

**2026-12-04**

- **Branches `develop` e `main` protegidas** (ruleset "Proteger develop e main" no GitHub):
  - não podem ser apagadas nem receber force push;
  - toda mudança entra por PR, com os checks de frontend e backend passando;
  - o admin (`dereklamego`) pode passar por cima das regras em caso de emergência.
- **Domínio de produção:** passa a ser `mestredocs.com.br` (com `www` redirecionando), no lugar de `app.mestredocs.com.br`, porque o site e o sistema são um app só. `FRONTEND_URL` do `production` atualizado.
- **Actions de PRs de fora:** os workflows de PRs vindos de fork só rodam depois que você aprova, para qualquer pessoa de fora (antes, só para quem contribuía pela primeira vez).
- **Anti-robô no ar em dev:**
  - Widget `MestreDocs` criado no Turnstile (hostnames `dev.mestredocs.com.br` e `mestredocs.com.br`, modo Managed). `TURNSTILE_SITE_KEY` e `TURNSTILE_SECRET_KEY` gravados em `development` e `production`.
  - PR #13 mergeado. O primeiro deploy rodou antes das chaves, então o deploy de dev foi disparado de novo à mão; `/api/auth/config` passou a entregar a Site Key.
  - Conferido: cadastro direto na API sem token responde 400 (`CAPTCHA_FAILED`); a tela de cadastro mostra o widget, e o navegador headless fica preso no "Confirme que é humano" com o botão desabilitado.
- **Anti-robô no cadastro (PR #13):**
  - Cloudflare Turnstile na tela de cadastro.
  - O backend confere o token antes de criar a conta: sem token válido, responde 400 e nenhuma conta é criada (nem e-mail de boas-vindas). Se a Cloudflare não responder, responde 503 em vez de liberar.
  - Sem `TURNSTILE_SECRET_KEY` a verificação é pulada, então nada muda até as chaves serem gravadas.
  - Conferido contra a Cloudflare real com as chaves de teste públicas dela.
- **Cabeçalho dos e-mails (PR #11, aberto):** ainda mostrava o logotipo "GeraDoc". Passou a escrever "MestreDocs". Os 5 e-mails foram reenviados de teste com o cabeçalho novo e aprovados.

**2026-12-03**

- **E-mails no ar em dev (Resend):**
  - Domínio `mestredocs.com.br` adicionado no Resend (região São Paulo). Os registros foram criados no Route 53: TXT `resend._domainkey` (DKIM), CNAME `send` e `rsend` (envio) e TXT `_dmarc` (`p=none`).
  - `RESEND_API_KEY` (chave `mestredocs-dev`, só envio) gravado no `development`.
  - Teste com cadastro, compra e upgrade: boas-vindas, assinatura confirmada, plano alterado e pagamento recebido chegaram, um de cada.
- **E-mails sem duplicata (PR #10):** os e-mails do webhook vão ao Resend com uma chave de idempotência (sessão do checkout, fatura ou evento). Se a Lambda morrer depois de enviar e a Stripe reenviar o evento, o Resend descarta a cópia.
- **Manter assinatura (PR #9):** botão no aviso de cancelamento e rota `POST /api/payments/resume-subscription`, que desfaz o cancelamento agendado no mesmo plano, sem cobrar nada.
- **Teste de ponta a ponta em dev com navegador headless** (Playwright, conta nova, cartão `4242`): cadastro, checkout, upgrade, downgrade agendado, cancelar a mudança, cancelar a assinatura e manter assinatura. Na Stripe ficou uma assinatura só, com as faturas certas, e os logs não mostraram erro.
- **Troca de plano na assinatura existente (PR #8, mergeado):**
  - Antes, quem já assinava e escolhia outro plano passava por um novo checkout e ficava com **duas** assinaturas cobrando.
  - Agora `POST /api/payments/change-plan` altera a assinatura que já existe:
    - upgrade na hora, com cobrança proporcional (se o cartão recusar, nada muda e a API responde 402);
    - downgrade agendado para o fim do período, com um *subscription schedule*;
    - plano grátis cancela no fim do período;
    - escolher um plano pago desfaz um cancelamento pendente.
  - `DELETE /api/payments/scheduled-change` desfaz o downgrade agendado. O checkout responde 409 para quem já assina, e `PATCH /auth/plan` não vale mais para assinaturas da Stripe.
  - A tela de assinatura abre no ciclo atual, pede confirmação no upgrade e mostra o downgrade agendado.
  - Testado contra o sandbox real da Stripe (proporcional, fases do schedule, liberação, retomada e cartão recusado) e com 32 testes de integração.
- PR #6 mergeado. Compra repetida em dev com uma conta nova: um único e-mail de compra, nenhum e-mail de troca de plano e nenhum erro de lock no Neon.
- **Webhook da Stripe consistente (PR #6):**
  - Testes de integração com Postgres real mostraram eventos simultâneos processados em dobro, e-mails duplicados, uma leitura antiga sobrescrevendo um upgrade e status (`incomplete`, `incomplete_expired`, `paused`) mantendo o plano pago.
  - Correção:
    - reserva atômica do evento em `StripeEvent` (colunas `claimedAt` e `processedAt`, migration `20261203150000_stripe_event_claim`), com 409 para entregas simultâneas;
    - lock por usuário (`pg_advisory_xact_lock`) ao sincronizar a assinatura;
    - e-mail de troca de plano só dentro da mesma assinatura.
  - A CI ganhou um Postgres para esses testes (`TEST_DATABASE_URL`).
- **Webhook de teste do Stripe:**
  - Destino `mestredocs-dev` criado no sandbox "GeraDoc - DEV" para `https://api-dev.mestredocs.com.br/api/payments/webhook`, com payload "Instantâneo", API `2026-03-25.dahlia` e os 6 eventos do passo 5.4.
  - `STRIPE_WEBHOOK_SECRET` gravado no Environment `development`, seguido de deploy manual (run `47123756442`).
  - Teste com o cartão `4242`: o plano mudou para Profissional e a assinatura foi gravada.
  - Os logs mostram "Usuário não encontrado" para `customer.subscription.created` e para a primeira fatura. É uma corrida esperada: esses eventos chegam antes do `checkout.session.completed`, que é quem liga o cliente do Stripe ao usuário. Nada se perde, porque o checkout sincroniza a assinatura e o e-mail da primeira fatura é pulado de propósito.
  - Os e-mails não saíram porque falta o `RESEND_API_KEY` (próximo passo).
- **Site de dev funcionando:**
  - `VITE_API_URL` gravada em Environment variables. O bundle publicado chama `https://api-dev.mestredocs.com.br/api`, e o CORS da API aceita a origem `https://dev.mestredocs.com.br` com cookie.
  - O Amplify novo (`amplifygen3`) **não tem "Rewrites and redirects"**, nem em Settings, nem em Domains. A solução foi no build (PR #5): o `vite-spa-routes.ts` copia o `index.html` para cada rota do `src/App.tsx` e faz o build falhar se uma rota nova não estiver na lista.
  - Cadastro e login testados: pela API (cookie `mestredocs_dev_token`, `/auth/me` 200, senha errada 401) e no navegador. Ficou um usuário de teste no banco de dev, `teste-claude-1796305844@exemplo.com`.
  - Depois do merge, `/login`, `/app`, `/app/clientes` e `/admin/logs` respondem 200. `/app/clientes/:id` ainda dá 404 ao recarregar, porque o host não serve o `404.html`.
- **Amplify (site de dev):**
  - App `mestredoc` criado no console, na conta Hello World. É o **Amplify novo** ("Deployments", "Add data and auth"). A AWS CLI 2.34 (`aws amplify`) não enxerga esse app, então ele só se configura pelo console.
  - O primeiro ambiente se chama "production" (padrão do Amplify novo), mas roda a branch `develop`: para nós, é o **dev**.
  - O deploy `qjh3h07ucm` foi feito com sucesso a partir do merge do PR #4.
  - Domínio `dev.mestredocs.com.br` adicionado no Amplify (Target: o ambiente "production"). O Amplify criou sozinho no Route 53 o CNAME `dev` → `mestredoc.amplify.app`, a validação do ACM e o TXT `_amplify-challenge`. HTTPS ok.
  - Problemas encontrados:
    - o build não recebeu `VITE_API_URL` e o bundle chama `localhost:3000`;
    - sem rewrite de SPA, as rotas internas dão 404.
- Alias da conta AWS trocado de `mestredocs` para `dereklamego`. O login do usuário IAM fica em https://dereklamego.signin.aws.amazon.com/console.
- PR #4 mergeado. O deploy de dev ficou verde, com o smoke test passando.
- PR #2 (`feature/redesign-site` → `develop`) mergeado. O primeiro deploy de dev (run `47018744643`) passou pelo login OIDC, pela checagem da conta e pelas migrations no Neon, mas falhou no Serverless em dois pontos:
  1. A role não podia gravar o parâmetro `/serverless-framework/deployment/s3-bucket` no SSM. Corrigido no `infra/github-oidc-role.yml` com `ssm:PutParameter`, `DeleteParameter` e `AddTagsToResource`, só nesse prefixo. A stack já foi atualizada na AWS.
  2. O `serverless-domain-manager` procurava uma API REST (`ApiGatewayRestApi`), mas o backend usa HTTP API. Corrigido com `apiType: http` (e TLS 1.2) em `custom.customDomain` no `backend/serverless.yml`.
  3. Com essas duas correções, a stack `mestredocs-backend-dev` foi criada (CREATE_COMPLETE), mas a Lambda dava erro 500 ao iniciar: `ERR_REQUIRE_ESM`, porque a `jose` (usada no login com Google e no middleware de auth) só existe como ES Module e o bundle é CommonJS. Corrigido com o `backend/tsup.config.ts`, que embute a `jose` no bundle (`noExternal`). Testado localmente com `--no-experimental-require-module`: `/health` respondeu 200.
- As correções foram para a branch `fix/deploy-dev`, com PR para a `develop`.
- PR #3 mergeado. O deploy de dev subiu: a stack foi atualizada, o domínio `api-dev.mestredocs.com.br` foi criado e `/health` responde 200 (banco e Stripe ok). O smoke test do workflow deu 403 porque rodou 10 s depois de criar o domínio, antes de o mapeamento propagar. Ele agora tenta por até ~5 min (branch `fix/smoke-test-retry`).

**2026-12-02**

- `SERVERLESS_ACCESS_KEY` gravado nos dois Environments.
- Conta criada no Serverless (org `dereklamegouokp`). A org entrou no `backend/serverless.yml`.
- **Região trocada de us-east-1 para us-east-2.**
  - A conta foi criada no novo modelo de "projetos" da AWS (Free plan). Ele cria uma Organization com três contas: Management `726921318233`, Identity Delegated Admin `231469974836` e o projeto Hello World `416113247428`.
  - A SCP `AdvancedModeRegionRestrictionSecurityControlPolicy` (`p-w6mdfeht`) só libera, em us-east-1 e us-west-2, os serviços globais (IAM, Route 53, ACM, CloudFront, Budgets...). Lambda, CloudFormation, API Gateway, S3 e Amplify só funcionam em **us-east-2**.
  - Optamos por mudar o deploy para us-east-2 em vez de editar a policy, porque a AWS pode recriá-la.
  - Mudaram: `backend/serverless.yml` (`provider.region`), `.github/workflows/deploy.yml`, `infra/github-oidc-role.yml`, `backend/README.md` e este arquivo.
- Upgrade da conta para o Paid plan, com limite de gasto de US$ 20 por mês. O upgrade não tem custo, e os créditos de US$ 100 continuam valendo.
- Certificado ACM pedido em us-east-2 e emitido (validação DNS reaproveitada).
- Role OIDC criada (stack `mestredocs-github-oidc`, us-east-2). `AWS_DEPLOY_ROLE_ARN` gravado nos dois Environments.
- Environments `development` e `production` criados no GitHub, com secrets e variáveis (lista em "Situação atual"). Os valores foram gravados direto do Neon e do `openssl`, sem passar pelo chat.
- Neon recriado em us-east-1 (`hidden-glitter-93797556`), com as branches `production` e `development`. As 8 migrations foram aplicadas nas duas. Teste ponta a ponta em dev: `/health` ok e cadastro com HTTP 201.
- DNS delegado ao Route 53 (zona `Z065449639G1PABM04JBS`) e certificado em us-east-1 emitido. Esse certificado acabou sem uso por causa da troca de região.
- Conta AWS pessoal, usuário IAM, perfil `mestredocs` e alerta de custo de US$ 5 criados. Domínio registrado no Registro.br.
- Branches `feature/redesign-site` e `develop` enviadas ao GitHub. O CI passou.
- Antes disso: nova marca MestreDocs (logo Monograma), CI/CD com GitHub Actions, ambientes dev e prod, e limpeza de `.md` antigos.

## Ambientes

| | **dev** | **prod** |
|---|---|---|
| Branch do git | `develop` | `main` |
| Site | `https://dev.mestredocs.com.br` | `https://mestredocs.com.br` |
| API | `https://api-dev.mestredocs.com.br` (Lambda stage `dev`) | `https://api.mestredocs.com.br` (Lambda stage `prod`) |
| Banco | branch `development` do Neon | branch principal (`production`) do Neon |
| Stripe | modo **teste** (cartões de teste) | modo **live** (cobrança real) |
| E-mails | Resend, com `[DEV]` no assunto | Resend |
| GitHub Environment | `development` | `production` |
| Cookie de login | `mestredocs_dev_token` | `mestredocs_token` |

O fluxo de trabalho:

1. Crie uma branch a partir da `develop` e abra um pull request para ela. O CI roda typecheck, testes e build.
2. Faça merge na `develop`. O backend é publicado em dev (GitHub Actions) e o site em `dev.mestredocs.com.br` (Amplify).
3. Teste em dev. Quando estiver bom, faça merge da `develop` na `main`. Tudo vai para produção do mesmo jeito.

Cada ambiente tem o próprio nome de cookie, definido no `backend/serverless.yml`. Por isso os dois podem dividir o domínio `mestredocs.com.br` sem que a sessão de um vaze para o outro.

```
Navegador ──▶ Amplify Hosting (1 app, 2 branches)    dev.mestredocs.com.br  /  mestredocs.com.br
     │
     └──────▶ API Gateway + Lambda (Fastify)        api-dev.mestredocs.com.br  /  api.mestredocs.com.br   [AWS us-east-2, conta pessoal]
                     │
                     ▼
              Neon Postgres (1 projeto, 2 branches)                                                      [AWS us-east-1, conta Neon]

Stripe (pagamentos) · Resend (e-mails) · Google (login) · GitHub Actions (CI/CD)
```

### Custo mensal esperado (os dois ambientes juntos)

| Item | Custo |
|------|-------|
| Lambda + API Gateway | ~US$ 0–1 (1 milhão de chamadas de Lambda por mês é grátis para sempre) |
| Amplify Hosting | centavos (sai dos US$ 100 de créditos da conta nova) |
| Route 53 (zona do domínio) | US$ 0,50 |
| Neon, Resend, GitHub Actions (repositório público) | US$ 0 nos planos grátis |
| Domínio `.com.br` no Registro.br | ~R$ 40 por **ano** |

---

## 1. Conta AWS pessoal

- [x] Criar a conta AWS (Free plan, US$ 100 em créditos).
- [ ] Ativar MFA no usuário root.
- [x] Billing → Budgets: criar um alerta de US$ 5 por mês.
- [x] Criar um usuário IAM (ou IAM Identity Center) para o dia a dia. Não usar o root.
- [x] Configurar a CLI nesta máquina com um perfil separado (região `us-east-2`):

```bash
aws configure --profile mestredocs
aws sts get-caller-identity --profile mestredocs   # deve mostrar o número da conta PESSOAL
```

O `backend/serverless.yml` faz deploy **sempre** com o perfil `mestredocs`, para nunca cair em outra conta configurada na máquina.

## 2. Domínio

O login usa cookie `httpOnly`, que só funciona com o site e a API no mesmo domínio raiz. **Sem domínio próprio, o login não funciona fora da sua máquina.**

- [x] Registrar `mestredocs.com.br` no [Registro.br](https://registro.br).
- [x] Na AWS (conta pessoal), criar uma **Hosted Zone** no Route 53 para `mestredocs.com.br`.
- [x] No Registro.br, trocar os servidores DNS do domínio pelos 4 servidores `ns-...awsdns...` que a Hosted Zone mostra. A propagação leva de minutos a algumas horas.
- [x] No ACM (Certificate Manager), **na região `us-east-2`** (a mesma da API), pedir um certificado público com os nomes `mestredocs.com.br` e `*.mestredocs.com.br`, com validação por DNS. Clique em "Create records in Route 53" e espere ficar "Issued". Esse certificado cobre `api.` e `api-dev.`.

Os domínios do site (`app.` e `dev.`) são configurados direto no Amplify (passo 9), que cria os próprios certificados.

## 3. Banco de dados (Neon)

- [x] Criar a conta no [Neon](https://neon.com).
- [x] Criar um projeto `mestredocs` na região **AWS US East 1 (N. Virginia)**.
- [x] Branches: a branch principal (normalmente `production`) é o banco de **prod**. Crie uma branch `development` a partir dela (ou use a que o Neon já cria) para **dev**. O plano Free permite até 10 branches por projeto.
- [x] Para **cada** branch, em "Connect", copiar as duas connection strings:
  - **Pooled** (host com `-pooler`): é a `DATABASE_URL`. Acrescente `&pgbouncer=true&connection_limit=1` no fim.
  - **Direta** (mesmo host, sem `-pooler`): é a `DIRECT_URL`, usada só pelas migrations.

```env
DATABASE_URL="postgresql://usuario:senha@ep-xxxx-pooler.us-east-1.aws.neon.tech/neondb?sslmode=require&pgbouncer=true&connection_limit=1"
DIRECT_URL="postgresql://usuario:senha@ep-xxxx.us-east-1.aws.neon.tech/neondb?sslmode=require"
```

As migrations são aplicadas automaticamente em cada deploy (`prisma migrate deploy`), em dev antes de chegar em prod.

- [ ] **Em dev**, se quiser contas de teste, rode o seed uma vez, de dentro de `backend/`, com as URLs da branch `development` exportadas: `npx tsx prisma/seed.ts`. Ele cria `free@`, `pro@` e `admin@geradoc.com`, todas com a senha `123456`.
- [ ] **Nunca rode o seed em prod.**
- [ ] Depois do primeiro deploy de prod, crie o primeiro administrador: cadastre-se pelo site e promova a conta, de dentro de `backend/` e com as URLs de prod exportadas: `npx tsx prisma/promover.ts seu@email.com <PLANO> ADMIN`.

## 4. Segredo do JWT

- [x] Gerar **dois** valores diferentes, um por ambiente, e guardar como `JWT_SECRET` em cada um:

```bash
openssl rand -base64 48
```

Trocar o valor de prod depois desloga todos os usuários.

## 5. Stripe (pagamentos)

### 5.1 Conta

- [ ] Renomear a conta, que ainda está como "GeraDoc":
  - Settings → Business → **Account details**: nome da conta.
  - Settings → Business → **Public details**: nome público (aparece no checkout e nos recibos) e a descrição na fatura do cartão (*statement descriptor*).
  - Product catalog: renomeie os produtos que ainda tiverem "GeraDoc" no nome, nos modos teste e live.
- [ ] Settings → Billing → **Customer portal**: ativar o portal nos modos teste e live (o app abre o portal para trocar cartão e cancelar).

### 5.2 dev (modo teste)

As chaves que você já usa hoje (`sk_test_`/`pk_test_`) são as de dev.

- [ ] Developers → Webhooks, **com o modo teste ligado**: criar um endpoint para `https://api-dev.mestredocs.com.br/api/payments/webhook` com os eventos listados em 5.4. O "Signing secret" dele é o `STRIPE_WEBHOOK_SECRET` de dev.
- Os `STRIPE_PRICE_*` são opcionais em dev: sem eles, o backend usa os preços de teste que já estão no código.

### 5.3 prod (modo live)

- [ ] Ativar a conta para o modo live (dados da empresa ou pessoa física e conta bancária).
- [ ] Developers → API keys (modo live): copiar `sk_live_...` (`STRIPE_SECRET_KEY`) e `pk_live_...` (`STRIPE_PUBLIC_KEY`).
- [ ] Criar no modo live os 2 produtos e os 6 preços recorrentes e guardar os IDs:

| Variável | Plano e ciclo |
|----------|---------------|
| `STRIPE_PRICE_PRO_MONTHLY` | Profissional, mensal |
| `STRIPE_PRICE_PRO_QUARTERLY` | Profissional, trimestral |
| `STRIPE_PRICE_PRO_YEARLY` | Profissional, anual |
| `STRIPE_PRICE_BUSINESS_MONTHLY` | Empresarial, mensal |
| `STRIPE_PRICE_BUSINESS_QUARTERLY` | Empresarial, trimestral |
| `STRIPE_PRICE_BUSINESS_YEARLY` | Empresarial, anual |

Com uma chave `sk_live_` o backend **se recusa a subir** se faltar algum desses IDs. Sem eles, ele usaria os preços de teste, que não existem no modo live.

- [ ] Conferir se os valores mostrados em `src/pages/Subscription.tsx` e na landing (`src/components/sections/Pricing.tsx`) batem com os preços criados no Stripe.
- [ ] Developers → Webhooks (modo live): criar um endpoint para `https://api.mestredocs.com.br/api/payments/webhook` com os eventos de 5.4. O "Signing secret" dele é o `STRIPE_WEBHOOK_SECRET` de prod.

### 5.4 Eventos do webhook (dev e prod)

- `checkout.session.completed`
- `customer.subscription.created`
- `customer.subscription.updated`
- `customer.subscription.deleted`
- `invoice.payment_succeeded`
- `invoice.payment_failed`

Cada endpoint tem o próprio `whsec_`. O do `stripe listen` local não serve em nenhum dos dois ambientes.

## 6. E-mails (Resend)

O sistema envia e-mails de boas-vindas, confirmação de compra, pagamento recebido, falha de cobrança e mudança de plano. Sem a chave, tudo funciona, mas nenhum e-mail sai.

- [x] Criar conta em [resend.com](https://resend.com). O plano grátis basta para começar.
- [x] Domains → adicionar `mestredocs.com.br` e criar no Route 53 os registros que o Resend mostrar (SPF, DKIM e, de preferência, DMARC). Esperar ficar "Verified".
- [ ] API Keys → gerar **duas** chaves com permissão de envio, uma por ambiente (`RESEND_API_KEY`). Assim dá para revogar a de dev sem afetar prod. A de dev (`mestredocs-dev`) já está gravada; falta a de prod (`mestredocs-prod`).
- [ ] Remetente, igual nos dois ambientes (precisa ser do domínio verificado):

```env
EMAIL_FROM="MestreDocs <nao-responda@mestredocs.com.br>"
```

Em dev, o assunto sai com `[DEV]` na frente automaticamente. Para ver os e-mails sem enviar, rode o backend local e abra `http://localhost:3000/api/dev/emails/`.

## 7. Login com Google (opcional)

Sem esta configuração, o botão "Entrar com Google" simplesmente não aparece.

- [ ] Em [console.cloud.google.com/apis/credentials](https://console.cloud.google.com/apis/credentials), criar um projeto.
- [ ] Configurar a tela de consentimento OAuth (tipo "Externo") e **publicar o app**. Em modo "Teste", só usuários cadastrados conseguem entrar.
- [ ] Criar um "ID do cliente OAuth" do tipo "Aplicativo da Web", com as origens autorizadas `https://mestredocs.com.br`, `https://dev.mestredocs.com.br` e, se quiser testar local, `http://localhost:8080`.
- [ ] Guardar o ID como `GOOGLE_CLIENT_ID` nos dois ambientes. Não precisa da chave secreta nem de URI de redirecionamento.

## 7.1 Anti-robô no cadastro (Cloudflare Turnstile)

Sem esta configuração, o cadastro funciona sem a verificação (o widget não aparece). O código está no PR #13.

- [x] Criar conta grátis em [dash.cloudflare.com/sign-up](https://dash.cloudflare.com/sign-up). Não precisa mover o DNS para a Cloudflare: ele continua no Route 53.
- [x] No menu, **Turnstile → Add widget**:
  - Nome: `MestreDocs`
  - Hostnames: `dev.mestredocs.com.br` e `mestredocs.com.br` (um widget só serve os dois ambientes)
  - Modo: **Managed**
- [x] Ele mostra a **Site Key** (pública) e a **Secret Key**. Gravar nos dois Environments:

```bash
gh auth switch --user dereklamego
gh variable set TURNSTILE_SITE_KEY --env development -R dereklamego/geradoc   # cole a Site Key
gh secret set TURNSTILE_SECRET_KEY --env development -R dereklamego/geradoc   # cole a Secret Key
gh variable set TURNSTILE_SITE_KEY --env production -R dereklamego/geradoc
gh secret set TURNSTILE_SECRET_KEY --env production -R dereklamego/geradoc
gh auth switch --user dereklamego-tld
```

- [x] Fazer o merge do PR #13 (o deploy de dev já sobe com as chaves) e testar um cadastro em `https://dev.mestredocs.com.br/register`.

## 8. GitHub (CI/CD do backend)

### 8.1 Permissão para o GitHub publicar na AWS (sem guardar chaves)

- [ ] Criar a role que só os ambientes `development` e `production` deste repositório podem assumir:

```bash
aws cloudformation deploy \
  --template-file infra/github-oidc-role.yml \
  --stack-name mestredocs-github-oidc \
  --capabilities CAPABILITY_NAMED_IAM \
  --profile mestredocs --region us-east-2

aws cloudformation describe-stacks --stack-name mestredocs-github-oidc \
  --query "Stacks[0].Outputs" --profile mestredocs --region us-east-2
```

O valor `RoleArn` da saída vai na variável `AWS_DEPLOY_ROLE_ARN` dos dois ambientes. Se o repositório mudar de nome, ajuste o parâmetro `GitHubRepository` do template e rode o comando de novo.

### 8.2 Serverless Framework

- [x] Criar conta gratuita em [app.serverless.com](https://app.serverless.com) (org `dereklamegouokp`, já no `serverless.yml`) e gerar uma "Access Key" (Settings → Access Keys): é o `SERVERLESS_ACCESS_KEY`. A versão 4 do framework exige isso no CI.

### 8.3 Branch `develop`

- [x] Criar a branch a partir da `main` e enviá-la ao GitHub:

```bash
git checkout main && git pull
git checkout -b develop
git push -u origin develop
```

- [ ] Opcional: em Settings → General, definir `develop` como branch padrão, para os pull requests já abrirem contra ela.

### 8.4 Environments no GitHub

- [x] Em Settings → Environments, criar `development` e `production`.
- [x] Em "Deployment branches": `development` só aceita a `develop`; `production` só aceita a `main`. Opcional: em `production`, exigir aprovação manual em "Required reviewers".
- [ ] Cadastrar dentro de cada ambiente (veja em "Situação atual" o que já está gravado):

**Secrets** (valores sensíveis):

| Nome | development | production |
|------|-------------|------------|
| `DATABASE_URL` | Neon `development`, URL pooled | Neon `production`, URL pooled |
| `DIRECT_URL` | Neon `development`, URL direta | Neon `production`, URL direta |
| `JWT_SECRET` | valor de dev (passo 4) | valor de prod (passo 4) |
| `STRIPE_SECRET_KEY` | `sk_test_...` | `sk_live_...` |
| `STRIPE_WEBHOOK_SECRET` | `whsec_` do endpoint de teste | `whsec_` do endpoint live |
| `RESEND_API_KEY` | chave de dev | chave de prod |
| `SERVERLESS_ACCESS_KEY` | passo 8.2 | passo 8.2 |

**Variables** (valores não sensíveis):

| Nome | development | production |
|------|-------------|------------|
| `AWS_ACCOUNT_ID` | número da conta pessoal | número da conta pessoal |
| `AWS_DEPLOY_ROLE_ARN` | saída do passo 8.1 | saída do passo 8.1 |
| `FRONTEND_URL` | `https://dev.mestredocs.com.br` | `https://mestredocs.com.br` |
| `API_DOMAIN` | `api-dev.mestredocs.com.br` | `api.mestredocs.com.br` |
| `COOKIE_DOMAIN` | `.mestredocs.com.br` | `.mestredocs.com.br` |
| `STRIPE_PUBLIC_KEY` | `pk_test_...` | `pk_live_...` |
| `STRIPE_PRICE_*` | (opcional) | os 6 IDs do passo 5.3 |
| `EMAIL_FROM` | `MestreDocs <nao-responda@mestredocs.com.br>` | igual |
| `GOOGLE_CLIENT_ID` | passo 7 (opcional) | passo 7 (opcional) |

O deploy recusa qualquer conta AWS diferente de `AWS_ACCOUNT_ID`. Se `API_DOMAIN` ficar vazio, a API é publicada na URL padrão da AWS (`*.execute-api...`), mas o login só funciona com o domínio.

## 9. Frontend no Amplify Hosting

Um único app no Amplify, com uma branch por ambiente.

**Na prática (2026-12-03):** o console criou o app no **Amplify novo**. O app se chama `mestredoc` e o seu primeiro ambiente, "production", roda a `develop`. Os nomes dos menus mudaram: "Environment variables", "Domains", "Settings" e "Deployments" → "Create deployment". A CLI não configura esse tipo de app, então tudo é pelo console. Os checkboxes abaixo continuam valendo como lista do que configurar.

**Ordem:** crie o app só depois que a `develop` tiver o `amplify.yml` e a marca nova, ou seja, depois do merge do PR `feature/redesign-site`. Conecte **só a `develop`** primeiro. A `main` entra quando dev estiver validado. Conectar a `main` antes publica o site antigo em `mestredocs.com.br`.

- [ ] Antes de começar, confira que o navegador está logado no GitHub com a conta **pessoal** (`dereklamego`). O Amplify instala o GitHub App na conta logada.
- [ ] No console da AWS (conta pessoal, região **Ohio / `us-east-2`**): Amplify → "Deploy an app" → GitHub → repositório `geradoc`, branch **`develop`**. O Amplify usa o `amplify.yml` da raiz.
- [ ] Mais tarde, quando for para prod: no mesmo app, "Add branch" → `main`.
- [ ] Em "Environment variables", criar `VITE_API_URL` com valor por branch:
  - `main`: `https://api.mestredocs.com.br/api`
  - `develop`: `https://api-dev.mestredocs.com.br/api`
  - Não defina `VITE_USE_MSW`.
- [x] Rotas de SPA: o Amplify novo não tem "Rewrites and redirects". O build gera um `index.html` por rota (`vite-spa-routes.ts`), sem nada a configurar no console.
- [ ] Em "Custom domains", adicionar `mestredocs.com.br` e mapear os subdomínios: `dev` → branch `develop` agora e, quando a `main` entrar, `app` → branch `main`. Com a zona no Route 53, o Amplify cria os registros e os certificados sozinho.
- [ ] Opcional: em "Access control", proteger a branch `develop` com usuário e senha, para o ambiente de dev não ficar aberto ao público.

## 10. Primeiro deploy

Publique **dev primeiro**, confira tudo e só depois vá para prod.

1. Faça push na `develop` (ou rode Actions → Deploy → "Run workflow" escolhendo a `develop`). O workflow roda os checks, confere a conta AWS, aplica as migrations na branch `development` do Neon, publica a Lambda `dev` e testa `https://api-dev.mestredocs.com.br/health`. O Amplify publica `dev.mestredocs.com.br` em paralelo.
2. Faça a conferência do passo 11 em dev.
3. Faça merge da `develop` na `main`. O mesmo processo roda para prod.

Para fazer deploy da sua máquina em vez do GitHub, exporte as variáveis do ambiente e rode, dentro de `backend/`, `npm run build && npx serverless deploy --stage dev` (ou `--stage prod`). Na primeira vez, rode `npx serverless login`.

## 11. Conferência depois do deploy (em cada ambiente)

- [ ] `https://api[-dev].mestredocs.com.br/health` responde `status: "ok"`, com `database` e `stripe` em `ok`.
- [ ] Cadastro com e-mail e senha funciona e o e-mail de boas-vindas chega (em dev, com `[DEV]` no assunto). Confira também a caixa de spam.
- [ ] Recarregar uma página interna (ex.: `/login` ou `/termos`) não dá 404.
- [ ] Login com Google funciona (se configurado).
- [ ] Logado em dev, abrir prod (e vice-versa) não troca nem derruba a sessão do outro ambiente.
- [ ] Assinatura: em dev, com o cartão de teste `4242 4242 4242 4242`. Em prod, uma assinatura real (pode ser cancelada e estornada logo depois). O plano muda e o e-mail de compra chega.
- [ ] No Stripe, o endpoint do webhook do ambiente mostra entregas com resposta 200.

## 12. Pendências de produto antes de lançar

Não são chaves nem infraestrutura, mas bloqueiam ou merecem decisão antes de abrir ao público:

- **Termos de Uso:** `/termos` ainda diz "Em elaboração", mas o cadastro já pede o aceite dele. A Política de Privacidade (`/privacidade`) e o resumo da LGPD (`/lgpd`) foram escritos em 2026-12-06 e precisam da sua revisão; não citam razão social nem CNPJ. Ao mudar o texto, atualize `TERMS_VERSION` em `backend/src/shared/legal.ts` e a data no topo da página.
- **Contato e suporte:** a página `/contato` diz que não há canal de atendimento. Defina um e-mail real: a Política de Privacidade manda os pedidos da LGPD para essa página.
- **Documentação da API:** o Swagger fica público em `/docs` também em produção.
- **Monitoramento de erros:** não há Sentry ou equivalente. Os logs ficam no CloudWatch de cada Lambda.
- **Lint do frontend:** o `eslint` aponta 133 erros antigos, por isso o CI ainda não roda lint.
- **Nome do repositório:** ainda é `geradoc`. Se renomear para `mestredocs`, atualize o parâmetro `GitHubRepository` do passo 8.1 e reconecte o Amplify.
