# DeCasa OS — Resumo para quem vai colocar para rodar

## O que é

Sistema comercial sob medida para a **DeCasa Esquadrias** (fabricante de
esquadrias de alumínio: portas, janelas, guarda-corpos, fachadas). Não é um
CRM tradicional — a ideia é que o sistema capte leads, organize follow-up,
converse no WhatsApp e gere relatórios sozinho, com o mínimo de digitação
manual do vendedor, usando IA (API da Anthropic/Claude) em várias etapas.

O código já está **completo** (todos os módulos abaixo foram implementados).
O que falta é só configuração de ambiente e o primeiro deploy/execução.

## Stack técnica

- **Frontend + Backend:** Next.js 14 (App Router), TypeScript
- **Banco de dados:** PostgreSQL (modelado com Prisma) — hospedado no **Neon** (neon.tech)
- **Fila/agendamento:** Redis + BullMQ — hospedado no **Upstash** (upstash.com)
- **IA:** API da Anthropic (Claude) — vários agentes especializados (ver abaixo)
- **Autenticação:** NextAuth v5, login e-mail/senha com hash bcrypt
- **WhatsApp:** integração via Meta Cloud API (WhatsApp Business API oficial — ainda não configurada, o cliente usa WhatsApp Business normal hoje)
- **Deploy:** Dockerfile incluso; pensado para Railway, Render, Fly.io ou Vercel+similar

## Módulos implementados

1. **Central de Leads** — webhook único (`/api/leads/webhook`) recebe leads de qualquer canal; um agente de IA interpreta o texto bruto e extrai produto de interesse, urgência e valor estimado automaticamente.
2. **Funil/Kanban de Negociações** — drag & drop entre estágios, com medidor visual de probabilidade de fechamento em cada card.
3. **Orçamentos** — CRUD versionado, vinculado à negociação.
4. **Follow-up Inteligente** — job diário (BullMQ, 05h) que calcula prioridade de contato (tempo parado, valor, probabilidade) e gera mensagens personalizadas por IA. Tela "Fila do dia".
5. **WhatsApp** — webhook (`/api/whatsapp/webhook`) recebe mensagens, cria lead/negociação automaticamente para números novos, detecta intenção da mensagem por IA.
6. **Painel Executivo** — insights em linguagem natural gerados por IA a partir dos KPIs reais (não só gráficos).
7. **Prospecção B2B** — agente com busca web que pesquisa construtoras/arquitetos/engenharias e gera cadência de contato (respeitando LGPD — só dados públicos).
8. **Base de Conhecimento Técnica (RAG)** — artigos técnicos consultados pela IA antes de responder dúvidas de clientes.
9. **Aprendizado de Estilo de Vendas** — analisa negociações ganhas para a IA escrever mensagens parecidas com o estilo do vendedor.
10. **Segurança** — login, controle de permissão por papel, log de auditoria, backup automatizado do banco.

## O que já foi feito na configuração (estado atual)

- Conta criada no **Neon** (Postgres) — `DATABASE_URL` já configurada no `.env`.
- Conta criada no **Upstash** (Redis) — `REDIS_URL` em andamento.
- `npm install` já rodado com sucesso na máquina do cliente.

## O que falta fazer

1. Terminar de preencher o arquivo `.env` (copiar de `.env.example`):
   - `REDIS_URL` (Upstash)
   - `AUTH_SECRET` (gerar com `node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"`)
   - `ANTHROPIC_API_KEY` (criar em console.anthropic.com → API Keys)
2. Rodar as migrações do banco: `npm run db:migrate`
3. Criar o primeiro usuário admin: `npm run criar-usuario "Nome" "email" "senha"`
4. Rodar localmente: `npm run dev` (abre em `http://localhost:3000`)
5. Rodar o worker de follow-up como processo separado: `npx tsx src/server/jobs/dailyFollowUpJob.ts`
6. Quando for para produção: usar o `Dockerfile` incluso, subir em Railway/Render/Fly.io, e configurar o webhook do WhatsApp Business API oficial (documentado no `README.md` do projeto).

O `README.md` dentro do zip tem o passo a passo completo e o mapa de onde cada módulo do briefing original foi implementado no código.
