# Deploy do MestreDocs: o que falta, em ordem

Tudo o que precisa ser **criado ou configurado por você** para colocar o MestreDocs no ar, nos ambientes de **dev** e **prod**. O código já está pronto para o deploy; o que sobra são contas, domínio, chaves e cliques em painéis.

Atualizado em 2026-12-02.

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
     └──────▶ API Gateway + Lambda (Fastify)        api-dev.mestredocs.com.br  /  api.mestredocs.com.br   [AWS us-east-1, conta pessoal]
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
- [ ] Billing → Budgets: criar um alerta de US$ 5 por mês.
- [ ] Criar um usuário IAM (ou IAM Identity Center) para o dia a dia. Não usar o root.
- [ ] Configurar a CLI nesta máquina com um perfil separado (região `us-east-1`):

```bash
aws configure --profile mestredocs
aws sts get-caller-identity --profile mestredocs   # deve mostrar o número da conta PESSOAL
```

O `backend/serverless.yml` faz deploy **sempre** com o perfil `mestredocs`, para nunca cair em outra conta configurada na máquina.

## 2. Domínio

O login usa cookie `httpOnly`, que só funciona com o site e a API no mesmo domínio raiz. **Sem domínio próprio, o login não funciona fora da sua máquina.**

- [ ] Registrar `mestredocs.com.br` no [Registro.br](https://registro.br).
- [ ] Na AWS (conta pessoal), criar uma **Hosted Zone** no Route 53 para `mestredocs.com.br`.
- [ ] No Registro.br, trocar os servidores DNS do domínio pelos 4 servidores `ns-...awsdns...` que a Hosted Zone mostra. A propagação leva de minutos a algumas horas.
- [ ] No ACM (Certificate Manager), **na região `us-east-1`**, pedir um certificado público com os nomes `mestredocs.com.br` e `*.mestredocs.com.br`, com validação por DNS. Clique em "Create records in Route 53" e espere ficar "Issued". Esse certificado cobre `api.` e `api-dev.`.

Os domínios do site (`app.` e `dev.`) são configurados direto no Amplify (passo 9), que cria os próprios certificados.

## 3. Banco de dados (Neon)

- [x] Criar a conta no [Neon](https://neon.com).
- [ ] Criar um projeto `mestredocs` na região **AWS US East 1 (N. Virginia)**.
- [ ] Branches: a branch principal (normalmente `production`) é o banco de **prod**. Crie uma branch `development` a partir dela (ou use a que o Neon já cria) para **dev**. O plano Free permite até 10 branches por projeto.
- [ ] Para **cada** branch, em "Connect", copiar as duas connection strings:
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

- [ ] Gerar **dois** valores diferentes, um por ambiente, e guardar como `JWT_SECRET` em cada um:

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
  --profile mestredocs --region us-east-1

aws cloudformation describe-stacks --stack-name mestredocs-github-oidc \
  --query "Stacks[0].Outputs" --profile mestredocs --region us-east-1
```

O valor `RoleArn` da saída vai na variável `AWS_DEPLOY_ROLE_ARN` dos dois ambientes. Se o repositório mudar de nome, ajuste o parâmetro `GitHubRepository` do template e rode o comando de novo.

### 8.2 Serverless Framework

- [ ] Criar conta gratuita em [app.serverless.com](https://app.serverless.com) e gerar uma "Access Key": é o `SERVERLESS_ACCESS_KEY`. A versão 4 do framework exige isso no CI.

### 8.3 Branch `develop`

- [ ] Criar a branch a partir da `main` e enviá-la ao GitHub:

```bash
git checkout main && git pull
git checkout -b develop
git push -u origin develop
```

- [ ] Opcional: em Settings → General, definir `develop` como branch padrão, para os pull requests já abrirem contra ela.

### 8.4 Environments no GitHub

- [ ] Em Settings → Environments, criar `development` e `production`.
- [ ] Em "Deployment branches": `development` só aceita a `develop`; `production` só aceita a `main`. Opcional: em `production`, exigir aprovação manual em "Required reviewers".
- [ ] Cadastrar dentro de cada ambiente:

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

- [ ] No console da AWS (conta pessoal, `us-east-1`): Amplify → "Deploy an app" → GitHub → repositório `geradoc`, branch `main`. O Amplify usa o `amplify.yml` da raiz.
- [ ] No mesmo app, "Add branch" → `develop`.
- [ ] Em "Environment variables", criar `VITE_API_URL` com valor por branch:
  - `main`: `https://api.mestredocs.com.br/api`
  - `develop`: `https://api-dev.mestredocs.com.br/api`
  - Não defina `VITE_USE_MSW`.
- [ ] Em "Rewrites and redirects", adicionar a regra de SPA, que vale para as duas branches (sem ela, recarregar uma página interna dá 404):
  - Source: `</^[^.]+$|\.(?!(css|gif|ico|jpg|js|png|txt|svg|woff|woff2|ttf|map|json|webp)$)([^.]+$)/>`
  - Target: `/index.html`
  - Type: `200 (Rewrite)`
- [ ] Em "Custom domains", adicionar `mestredocs.com.br` e mapear os subdomínios: `app` → branch `main` e `dev` → branch `develop`. Com a zona no Route 53, o Amplify cria os registros e os certificados sozinho.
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
