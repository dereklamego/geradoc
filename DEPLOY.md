# Deploy do MestreDocs: o que falta, em ordem

Tudo o que precisa ser **criado ou configurado por você** para colocar o MestreDocs no ar, nos ambientes de **dev** e **prod**. O código já está pronto para o deploy; o que sobra são contas, domínio, chaves e cliques em painéis.

Atualizado em 2026-12-02.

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

**Próximos passos, em ordem:**

1. Fazer o merge do PR #6 (webhook da Stripe) e repetir uma compra em dev com o cartão `4242`. Conferir nos logs que sai um único e-mail de compra e que o lock funciona no Neon (pooler).
   - No Stripe, em Billing → recuperação de receita: depois de todas as novas tentativas, a assinatura tem que ficar **cancelada** ou **não paga**. Se ficar "vencida" (`past_due`), o inadimplente mantém o plano pago.
   - Ainda não feito: chave de idempotência no envio pelo Resend (id do evento) e o mesmo lock em `syncBilling`, `changePlan` e no cancelamento.
2. Opcional (proposto, ainda não feito):
   - recarregar `/app/clientes/:id` dá 404, porque o host não usa o `404.html` (navegar pelo app funciona). Correção possível: trocar a rota por `/app/clientes?id=...`;
   - fazer o build do frontend **falhar** quando `VITE_API_URL` não estiver definida em produção, em vez de cair em `localhost`.
3. Configurar o Resend (passo 6) e gravar `RESEND_API_KEY`. Quando o Resend mostrar os registros DNS, eles podem ser colados no chat: são públicos, e eu crio no Route 53.
4. Configurar o Google (passo 7), se quiser login com Google.
5. Renomear a conta do Stripe de "GeraDoc" para MestreDocs (passo 5.1).
6. Para prod:
   - as chaves live do Stripe, o webhook live e os 6 `STRIPE_PRICE_*` (passo 5.3);
   - no Amplify, um segundo ambiente para a `main`, com `app.mestredocs.com.br` e `VITE_API_URL` = `https://api.mestredocs.com.br/api`.
7. Segurança: ativar MFA no root e no usuário `dereklamego`.
8. Limpeza:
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

**2026-12-03**

- **Webhook da Stripe consistente (PR #6, aberto):**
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
| Site | `https://dev.mestredocs.com.br` | `https://app.mestredocs.com.br` |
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
Navegador ──▶ Amplify Hosting (1 app, 2 branches)    dev.mestredocs.com.br  /  app.mestredocs.com.br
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

- [ ] Criar conta em [resend.com](https://resend.com). O plano grátis basta para começar.
- [ ] Domains → adicionar `mestredocs.com.br` e criar no Route 53 os registros que o Resend mostrar (SPF, DKIM e, de preferência, DMARC). Esperar ficar "Verified".
- [ ] API Keys → gerar **duas** chaves com permissão de envio, uma por ambiente (`RESEND_API_KEY`). Assim dá para revogar a de dev sem afetar prod.
- [ ] Remetente, igual nos dois ambientes (precisa ser do domínio verificado):

```env
EMAIL_FROM="MestreDocs <nao-responda@mestredocs.com.br>"
```

Em dev, o assunto sai com `[DEV]` na frente automaticamente. Para ver os e-mails sem enviar, rode o backend local e abra `http://localhost:3000/api/dev/emails/`.

## 7. Login com Google (opcional)

Sem esta configuração, o botão "Entrar com Google" simplesmente não aparece.

- [ ] Em [console.cloud.google.com/apis/credentials](https://console.cloud.google.com/apis/credentials), criar um projeto.
- [ ] Configurar a tela de consentimento OAuth (tipo "Externo") e **publicar o app**. Em modo "Teste", só usuários cadastrados conseguem entrar.
- [ ] Criar um "ID do cliente OAuth" do tipo "Aplicativo da Web", com as origens autorizadas `https://app.mestredocs.com.br`, `https://dev.mestredocs.com.br` e, se quiser testar local, `http://localhost:8080`.
- [ ] Guardar o ID como `GOOGLE_CLIENT_ID` nos dois ambientes. Não precisa da chave secreta nem de URI de redirecionamento.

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
| `FRONTEND_URL` | `https://dev.mestredocs.com.br` | `https://app.mestredocs.com.br` |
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

**Ordem:** crie o app só depois que a `develop` tiver o `amplify.yml` e a marca nova, ou seja, depois do merge do PR `feature/redesign-site`. Conecte **só a `develop`** primeiro. A `main` entra quando dev estiver validado. Conectar a `main` antes publica o site antigo em `app.mestredocs.com.br`.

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

- **Termos de Uso e LGPD:** as páginas `/termos` e `/lgpd` ainda dizem "Em elaboração", e o produto trata CPF/CNPJ de terceiros e cobra assinatura.
- **Contato e suporte:** a página `/contato` diz que não há canal de atendimento. Defina um e-mail real.
- **Tela de assinatura:** `src/pages/Subscription.tsx` ainda lista "Múltiplos usuários", "Gerente de conta dedicado" e "Suporte prioritário", que o produto não entrega.
- **Documentação da API:** o Swagger fica público em `/docs` também em produção.
- **Monitoramento de erros:** não há Sentry ou equivalente. Os logs ficam no CloudWatch de cada Lambda.
- **Lint do frontend:** o `eslint` aponta 133 erros antigos, por isso o CI ainda não roda lint.
- **Nome do repositório:** ainda é `geradoc`. Se renomear para `mestredocs`, atualize o parâmetro `GitHubRepository` do passo 8.1 e reconecte o Amplify.
