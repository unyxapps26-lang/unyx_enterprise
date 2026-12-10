# Arquitetura técnica

## Visão geral

```text
Navegador (React SPA)
   │  HTTPS
   ├── GitHub Pages ─────────── arquivos estáticos do aplicativo (build do Vite)
   └── Supabase
         ├── Auth ───────────── login por e-mail/senha; fiscais por código da loja + código + senha
         ├── PostgREST ──────── leitura e escrita nas tabelas, sempre filtradas por RLS
         ├── Realtime ───────── atualização ao vivo das telas operacionais
         ├── Storage ────────── arquivos (cartazes, comprovantes de pagamento)
         ├── Postgres ───────── 92 tabelas, 107 funções (RPC), políticas RLS, pg_cron
         └── Edge Functions ─── ai-agent (OpenAI), staff-admin, atlas-bridge, ask-atlas
```

## Front-end

- Código em `unyx-enterprise/src`. React 19 + TypeScript, empacotado com Vite.
- Rotas em `src/app/routes/AppRouter.tsx`, telas carregadas sob demanda (lazy).
- Dados: camada `src/services/*` (chamadas ao Supabase) e `src/hooks/*` (TanStack Query).
- Permissões de tela em `src/lib/permissions.ts`; a autorização real é feita no banco (RLS).
- Interface: componentes em `src/components/ui` (base shadcn/Radix), padrões em `PADROES_DE_TELA.md`.

## Back-end (banco)

- Scripts SQL versionados em `supabase/*.sql` e `unyx_enterprise_supabase_schema.sql`.
- Multiempresa: cada registro pertence a uma organização (`organization_id`); usuários que não
  são administradores só veem a própria filial.
- Regras de negócio sensíveis ficam em funções do banco (RPC), por exemplo intervalos,
  alocação em postos, cobrança, ciclo do teste grátis.
- Tarefas agendadas com `pg_cron` (limpeza de contas de teste vencidas).

## Autenticação e perfis

| Perfil | Acesso |
|---|---|
| Dono (owner) e admin | Toda a empresa |
| Gerente de filial, supervisor | A própria filial |
| Operador, colaborador | Telas liberadas para o papel |
| Fiscal (acesso por código) | Só as telas liberadas pelo gerente |
| Admin da plataforma | Painel de administração da plataforma (planos, contas) |

## Integrações externas

| Integração | Onde |
|---|---|
| OpenAI | `supabase/functions/ai-agent` |
| ViaCEP | Consulta de endereço no cadastro |
| Atlas | `supabase/functions/atlas-bridge`, `ask-atlas`, `supabase/atlas_bridge.sql` |
| App de entregas | `supabase/entregas_app_bridge.sql` e Edge Function `entregas` (publicada, não versionada) |

## Construção e publicação

1. `cd unyx-enterprise && npm ci`
2. Variáveis em `.env.local` (modelo em `.env.example`): URL e chave pública do Supabase.
3. `npm run build` gera `dist/`.
4. O workflow `.github/workflows/deploy.yml` faz o build e publica no GitHub Pages a cada push na `main`.
5. Scripts SQL são aplicados no Supabase manualmente ou pelo CLI (`supabase/README.md`).
