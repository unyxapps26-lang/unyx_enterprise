# Auditoria do código — Unyx Enterprise

Verificação inicial feita em 10/12/2026 sobre o commit `679707e`. Não substitui pentest.

## 1. Repositório (item 6.1 do plano)

| Verificação | Resultado | Situação |
|---|---|---|
| Repositório principal identificado | `github.com/unyxapps26-lang/unyx_enterprise` (o anterior, `unyxapp-bit`, continua como remoto `old`) | APROVADO |
| Histórico preservado | 340 commits desde 30/04/2026, exportados em `03_EVIDENCIAS/historico_repositorio/commits.txt` | APROVADO |
| Autores identificáveis | 3 identidades, todas do titular (ver `matriz_titularidade.md`) | PENDENTE (prova) |
| Cópia de segurança independente | GitHub (2 repositórios) + cópia local | PENDENTE: fazer uma cópia offline (disco externo) |
| **Visibilidade** | **Os dois repositórios estão públicos** | **PENDENTE**: decidir se ficam privados (ver seção 4) |
| Configuração documentada | `unyx-enterprise/README.md`, `supabase/README.md`, `.env.example` | APROVADO |
| Reconstrução a partir das instruções | `npm ci && npm run build` em `unyx-enterprise`; publicação automática em `.github/workflows/deploy.yml` | APROVADO |

## 2. Segredos e credenciais

| Verificação | Resultado |
|---|---|
| Arquivos `.env` versionados | Nenhum (apenas `.env.example`). O `.env.local` existe só na máquina local. |
| Busca por chaves no código e no histórico (chaves OpenAI `sk-`, JWT `service_role`, chaves AWS, chaves privadas) | Nada encontrado |
| Chave anônima do Supabase no front-end | Esperado: chave pública, protegida pelas políticas RLS |
| Chave da OpenAI | Fica como segredo da Edge Function, fora do código |

## 3. Segurança mínima (item 5.5 do plano)

| Verificação | Resultado | Situação |
|---|---|---|
| HTTPS em produção | GitHub Pages e Supabase servem só HTTPS | APROVADO |
| Senhas | Guardadas pelo Supabase Auth (hash), nunca pelo app | APROVADO |
| Controle de acesso no servidor | Row Level Security ativado nas tabelas (115 comandos de ativação nos scripts SQL); `security_hardening.sql`, `admin_tools_hardening.sql` | APROVADO (verificação de leitura; teste de invasão não realizado) |
| Separação por filial | Regras de RLS por filial para quem não é admin | APROVADO (ver `operational_notes_branch_scope.sql` e afins) |
| Injeção de SQL | Acesso via cliente Supabase/PostgREST com parâmetros; funções em PL/pgSQL | APROVADO (verificação de leitura) |
| Versões das dependências fixadas | `package-lock.json` versionado | APROVADO |
| Testes automatizados | 45 arquivos de teste de unidade + 10 de ponta a ponta (Playwright) | APROVADO |

## 4. Repositórios públicos

Com o código público, qualquer pessoa pode ler e copiar o projeto. O arquivo `LICENSE`
(proprietário, todos os direitos reservados) deixa claro que nenhum uso é permitido, mas não
impede a cópia de fato. Para o registro não é obrigatório que o código seja privado, mas o
plano recomenda não expor o material.

Atenção: a hospedagem atual usa GitHub Pages. Em conta gratuita, o GitHub Pages só publica a
partir de repositório público. Tornar o repositório privado exige o plano GitHub Pro ou mudar a
hospedagem (por exemplo, Cloudflare Pages ou Vercel, que publicam a partir de repositório
privado na conta gratuita).

## 5. Pendências para o congelamento

1. ~~Substituir `hero.png` e os modelos de cartaz com a marca "Carrossel"~~ — removidos do app em 2026-12-11.
2. Remover os arquivos de modelo não usados (`react.svg`, `vite.svg`, `icons.svg`).
3. Trazer para o repositório o código da Edge Function `entregas`, que está publicada mas não versionada.
4. Decidir a visibilidade dos repositórios.
5. Rodar a auditoria funcional (item 5 do plano) com um usuário de teste.
