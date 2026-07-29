# DeCasa OS — Documentação Técnica Oficial

Versão do sistema: **0.1.0**  
Stack documentada com base no código da branch `main` (etapas 1–19).

---

## 1. Visão geral da arquitetura

### 1.1 Stack principal

| Camada | Tecnologia |
|--------|------------|
| Frontend / Backend | **Next.js 14** (App Router) + **TypeScript** |
| Estilo | **Tailwind CSS** |
| Persistência | **Prisma ORM** + **PostgreSQL** |
| Autenticação | **Auth.js / NextAuth v5** (Credentials + JWT) |
| Validação | **Zod** |
| IA (intenção WhatsApp) | **Groq** (`groq-sdk`) |
| Hash de senha | **bcryptjs** |
| Testes | **Vitest** |

### 1.2 Princípios de organização

- **App Router** em `src/app/`: páginas UI e rotas HTTP (`route.ts`).
- **Services** em `src/services/`: regras de negócio e acesso ao Prisma (sem lógica HTTP).
- **Lib** em `src/lib/`: utilitários puros, Auth.js, singleton do Prisma.
- Rotas de API sensíveis e páginas autenticadas passam pelo **middleware** (exceto `/login`, `/api/auth/*` e `/api/whatsapp/webhook`).
- APIs que consultam o banco usam `export const dynamic = "force-dynamic"` para evitar pré-render estático sem DB.

### 1.3 Estrutura de diretórios (resumo)

```text
decasa-os/
├── prisma/
│   ├── schema.prisma
│   └── migrations/
├── scripts/
│   └── criarPrimeiroUsuario.ts
├── src/
│   ├── app/                 # App Router (UI + API)
│   │   ├── api/             # Endpoints REST
│   │   ├── deals/           # Kanban, detalhes, orçamentos
│   │   ├── follow-ups/      # Fila do dia
│   │   ├── leads/new/       # Cadastro de lead
│   │   ├── messages/        # Histórico WhatsApp
│   │   ├── reports/         # Métricas
│   │   ├── settings/        # Perfil / sessão
│   │   ├── login/
│   │   ├── loading.tsx
│   │   └── error.tsx
│   ├── components/          # AppNav, SessionProvider, etc.
│   ├── lib/                 # dates, phone, auth, db
│   ├── services/            # Camada de domínio
│   └── middleware.ts
├── vitest.config.ts
├── next.config.js           # Headers de segurança
└── package.json
```

`src/server/` contém código legado (PT) e está **excluído** do `tsconfig` — não faz parte do stack ativo.

---

## 2. Modelagem de dados e domínio (Prisma)

Fonte: `prisma/schema.prisma`.

### 2.1 Enums

| Enum | Valores |
|------|---------|
| `UserRole` | `ADMIN`, `SELLER` |
| `LeadChannel` | `WHATSAPP`, `INSTAGRAM`, `GOOGLE`, `REFERRAL`, `OTHER` |
| `DealStage` | `NEW`, `BUDGETING`, `NEGOTIATION`, `WON`, `LOST` |
| `BudgetStatus` | `DRAFT`, `SENT`, `APPROVED`, `REJECTED` |
| `MessageDirection` | `INBOUND`, `OUTBOUND` |

### 2.2 Entidades

#### `User`
- Autenticação local: `email` (único) + `passwordHash` (bcrypt).
- Papel: `role` (`ADMIN` / `SELLER`).
- Relação: 1:N com `Deal` (responsável pela negociação).
- **Nunca** exposto nas listagens de deals/follow-ups (`passwordHash` omitido via `select`).

#### `Lead`
- Dados do contato: `name`, `phone` (normalizado só com dígitos), `email?`, `channel`.
- Relação: 1:N com `Deal` (um lead pode ter várias negociações ao longo do tempo).
- Índice em `phone` para lookup do webhook WhatsApp.

#### `Deal`
- Negociação do funil: `title`, `stage`, `estimatedValue?`, `probability`.
- Vínculos: `leadId`, `userId`.
- Relaciona `Activity[]`, `Budget[]`, `Message[]`.

#### `Budget` (orçamentos versionados)
- **Não existe** um model separado `BudgetVersion`.
- Versionamento: campo `version` (inteiro) + `@@unique([dealId, version])`.
- Cada versão guarda `totalValue`, `items` (JSON: descrição, quantidade, preço unitário) e `status` (default `DRAFT`).
- Nova versão = `max(version) + 1` (com retry em conflito `P2002`).

#### `Activity` (follow-ups)
- Pendências da fila: `description`, `dueDate`, `completed`.
- Fila do dia considera fuso **`America/Sao_Paulo`** (bounds UTC do dia corrente).
- Deals ativos sem atividade pendente recebem auto-criação de follow-up no carregamento da fila.

#### `Message` (WhatsApp)
- `content`, `direction` (`INBOUND` / `OUTBOUND`).
- Enriquecimento IA (Groq): `intent?`, `extractedData?` (JSON).
- Sempre ligada a um `Deal` (`onDelete: Cascade`).

### 2.3 Diagrama de relações (simplificado)

```text
User ──< Deal >── Lead
            │
            ├──< Activity
            ├──< Budget   (versionado por dealId + version)
            └──< Message
```

---

## 3. Principais módulos e rotas

### 3.1 Páginas UI (ativas)

| Rota | Função |
|------|--------|
| `/` | Redirect para `/follow-ups` |
| `/login` | Login Credentials (NextAuth) |
| `/follow-ups` | Fila do dia (filtros Hoje / Atrasadas / Todas) |
| `/deals` | Kanban do funil |
| `/deals/[dealId]` | Detalhes + timeline de mensagens |
| `/deals/[dealId]/budgets` | Orçamentos versionados |
| `/leads/new` | Cadastro de lead + deal inicial |
| `/messages` | Histórico global de mensagens |
| `/reports` | Painel de métricas |
| `/settings` | Perfil da sessão + logout |

Rotas legadas PT (`/painel`, `/negociacoes`, etc.) redirecionam ou estão desativadas.

### 3.2 APIs REST (stack ativo)

| Método | Endpoint | Descrição |
|--------|----------|-----------|
| `GET`/`POST` | `/api/auth/[...nextauth]` | Handlers Auth.js |
| `POST` | `/api/leads` | Cria Lead + Deal (`NEW`); body: `name`, `phone`, `channel`, `userId`, `email?` |
| `GET` | `/api/deals` | Lista deals (lead + user sem hash) |
| `GET` | `/api/deals/[id]` | Detalhe consolidado (lead, user, budgets, messages) |
| `PATCH` | `/api/deals/[id]/stage` | Atualiza estágio (`DealStage`) |
| `GET` | `/api/deals/[id]/budgets` | Lista budgets do deal (`version desc`) |
| `POST` | `/api/budgets` | Nova versão de orçamento (`dealId`, `totalValue`, `items[]`) |
| `GET` | `/api/follow-ups/today` | Fila pendente (hoje + atrasados, SP) |
| `PATCH` | `/api/follow-ups/[id]/complete` | Marca atividade como concluída |
| `GET` | `/api/metrics` | Agregados do CRM (funil, pipeline, follow-ups) |
| `GET` | `/api/messages` | Últimas mensagens (até 100) com deal/lead |
| `POST` | `/api/whatsapp/webhook` | Ingresso WhatsApp (público); persiste Message + intent Groq |

**Proteção:** middleware exige sessão nas APIs (exceto auth e webhook WhatsApp). Sem sessão → **401**.

**Legado (501):** `/api/painel`, `/api/fila-do-dia`, `/api/negociacoes`, `/api/orcamentos`, `/api/prospeccao`, `/api/base-tecnica`, `/api/leads/webhook`.

### 3.3 Services (`src/services/`)

| Service | Responsabilidade |
|---------|------------------|
| `leadService` | `createLeadWithDeal`, normalização de telefone |
| `dealService` | `listDeals`, `getDealById`, `updateDealStage` |
| `budgetService` | `createBudget`, `listBudgetsByDeal` |
| `followUpService` | Fila do dia, `completeActivity` |
| `whatsappService` | Processamento inbound + atualização de deal por intent |
| `aiService` | Classificação de intent via Groq (fallback seguro) |
| `messageService` | Listagem global de mensagens |
| `metricsService` | Agregações do dashboard |

---

## 4. Regras de negócio e utilitários

### 4.1 Fuso horário `America/Sao_Paulo`

Implementação em `src/lib/dates.ts`:

- `getSaoPauloDayBounds(now)` → `dateStr`, `startOfDay`, `endOfDay` (UTC).
- `isOverdue(dueDate, now)` / `isDueToday(dueDate, now)` → comparação por calendário SP.
- Usado na fila de follow-ups, métricas e formatação de datas na UI.

### 4.2 Telefone

- `normalizePhone` em `src/lib/phone.ts`: remove tudo que não for dígito.
- Aplicado em leads e webhook WhatsApp; validação mínima ≥ 8 dígitos no service.

### 4.3 Autenticação

- Credentials: e-mail + senha vs `User.passwordHash` (`bcrypt.compare`).
- Sessão JWT com `id`, `name`, `email`, `role`.
- Login em `/login`; logout em nav e em `/settings`.
- Seed admin: `npm run criar-usuario -- "Nome" "email" "senha"`.

### 4.4 IA (Groq)

- Intents: `NEW_BUDGET`, `SUPPORT`, `GENERAL_INQUIRY`, `CLOSING`, `UNKNOWN`.
- Falha de API/parse → fallback `UNKNOWN` (não quebra o webhook após persistir a mensagem).
- Alguns intents atualizam estágio/`estimatedValue` do deal.

### 4.5 Testes (Vitest)

- Script: `npm test` → `vitest run`.
- Config: `vitest.config.ts` (alias `@/*`).
- Cobertura atual (funções puras, sem DB):
  - `src/lib/phone.test.ts`
  - `src/lib/dates.test.ts`

### 4.6 Produção (hardening)

- Headers em `next.config.js`: `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`.
- `src/app/loading.tsx` e `src/app/error.tsx` no App Router.
- Erros de API: mensagens controladas (400/404) + `"Internal server error"` (500), sem stack no JSON.

---

## 5. Configuração e execução local

### 5.1 Pré-requisitos

- Node.js 18+
- PostgreSQL acessível (local/Docker)
- Conta Groq (opcional para classificação de intent)

### 5.2 Variáveis de ambiente

Copie `.env.example` para `.env`:

```env
DATABASE_URL="postgresql://usuario:senha@localhost:5432/decasa_os"
AUTH_SECRET=""          # obrigatório — gerar com crypto.randomBytes
GROQ_API_KEY=""         # opcional
GROQ_MODEL="llama-3.1-8b-instant"
```

Gerar `AUTH_SECRET`:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
```

### 5.3 Instalação e banco

```bash
npm install
npx prisma migrate deploy   # ou: npm run db:migrate
npx prisma generate         # ou: npm run db:generate
npm run criar-usuario -- "Admin" "admin@empresa.com" "senha-forte"
```

### 5.4 Desenvolvimento

```bash
npm run dev
```

Acesse `http://localhost:3000` → login em `/login`.

### 5.5 Qualidade

```bash
npm test          # Vitest
npm run build     # build de produção Next.js
npm start         # servir build
```

### 5.6 Webhook WhatsApp (desenvolvimento)

Endpoint público (sem sessão):

```http
POST /api/whatsapp/webhook
Content-Type: application/json

{
  "phone": "11999990000",
  "message": "Quero um orçamento de janelas",
  "name": "Cliente Exemplo"
}
```

Requer ao menos um `User` no banco (responsável default = usuário mais antigo).

---

## 6. Segurança (resumo operacional)

| Controle | Comportamento |
|----------|---------------|
| Sessão | JWT Auth.js; rotas privadas via middleware |
| Senhas | Apenas hash bcrypt; nunca retornado nas APIs |
| APIs | Zod + erros de domínio; 500 genérico |
| Webhook | Público por desenho de etapa; endurecer (token/Meta) em produção real |
| Headers | Configurados em `next.config.js` |

---

## 7. Referência rápida de comandos

| Comando | Uso |
|---------|-----|
| `npm run dev` | Desenvolvimento |
| `npm run build` | Build produção |
| `npm start` | Servir build |
| `npm test` | Testes unitários |
| `npm run db:migrate` | Migrações Prisma (dev) |
| `npm run db:studio` | Prisma Studio |
| `npm run criar-usuario` | Criar/atualizar admin |

---

*Documento gerado a partir do código real do repositório DeCasa OS. Em caso de divergência, o código-fonte e o `schema.prisma` prevalecem.*
