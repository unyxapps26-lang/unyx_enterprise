# Matriz de titularidade — Unyx Enterprise

Levantada em 10/12/2026 a partir do histórico git (340 commits, de 30/04/2026 a 10/12/2026).

## 1. Identidades de autor no histórico

| Nome no commit | Commits | Quem é | Situação |
|---|---|---|---|
| unyxapp-bit | 229 | Titular (declarado pelo titular em 10/12/2026) | **PENDENTE**: guardar prova de que a conta/e-mail é do titular |
| Marco Aurelio | 58 | Titular (declarado pelo titular em 10/12/2026) | **PENDENTE**: idem |
| unyxapps26-lang | 53 | Titular (declarado pelo titular em 10/12/2026) | **PENDENTE**: idem |

As três identidades usam três e-mails diferentes. Prova sugerida para cada uma: captura da
conta do GitHub logada, com o e-mail de cadastro visível, e acesso à caixa de e-mail
correspondente. Guardar em `03_EVIDENCIAS/comprovantes_de_desenvolvimento/`.

Repositórios: `github.com/unyxapp-bit/unyx_enterprise` (original) e
`github.com/unyxapps26-lang/unyx_enterprise` (atual, desde 30/11/2026). Os dois são do titular.

## 2. Uso de ferramentas de IA

| Ferramenta | Commits com co-autoria registrada |
|---|---|
| Claude Sonnet 4.6 | 96 |
| Claude Sonnet 5.5 | 19 |
| Claude Opus 5.5 | 53 |
| **Total** | **168 de 340** |

O código foi escrito com assistentes de IA, sob direção, revisão e decisão do titular, e o
histórico registra isso de forma transparente. O tratamento de código produzido com IA na
legislação brasileira de direito autoral ainda não está pacificado. **PENDENTE:** levar este
ponto a um advogado de propriedade intelectual antes de assinar a Declaração de Veracidade.

## 3. Titularidade por parte do sistema

| Parte do sistema | Quem criou | Prova disponível | Situação |
|---|---|---|---|
| Front-end (`unyx-enterprise/src`, 250 arquivos TS/TSX) | Titular, com assistentes de IA | Histórico git | PENDENTE (itens 1 e 2) |
| Banco de dados (92 tabelas, 107 funções, políticas RLS) | Titular, com assistentes de IA | `supabase/*.sql`, `unyx_enterprise_supabase_schema.sql` | PENDENTE (itens 1 e 2) |
| Objetos recuperados do banco (cobrança, financeiro, estoque, compras) | Titular | `supabase/recovered_db_only_objects_2026-11.sql` (exportado do banco em 30/11/2026) | PENDENTE (itens 1 e 2) |
| Funções de servidor (`supabase/functions`: ai-agent, staff-admin) | Titular, com assistentes de IA | Histórico git | PENDENTE (itens 1 e 2) |
| Edge Function `entregas` (publicada no Supabase) | A verificar | **Não está no repositório** | **PENDENTE**: exportar o código para o repositório ou documentar que fica fora |
| Integração com o Atlas (`atlas-bridge`, `ask-atlas`, `atlas_bridge.sql`, telas da ponte) | Titular | Histórico git | DECIDIR: o Atlas está fora do escopo deste registro; definir se a ponte entra no pacote do Enterprise |
| Design e textos das telas | Titular, com assistentes de IA | Histórico git | PENDENTE (itens 1 e 2) |
| Componentes de UI (shadcn/Radix) | Terceiros, adaptados no projeto | Licença MIT | APROVADO: licença verificada; não reivindicar autoria do componente original |
| Bibliotecas npm | Terceiros | `inventario_dependencias.md` | APROVADO: nenhuma licença copyleft forte |
| Ilustração `hero.png` | Terceiro (modelo do Vite) | — | RESOLVIDO: removida em 2026-12-11 |
| Modelos de cartaz (`public/templates/cartazes`) | Terceiro (marca "Carrossel Supermercados" e foto de banco de imagens) | — | RESOLVIDO: removidos em 2026-12-11; a biblioteca pública ficou vazia |

## 4. Critério de aprovação (item 6.4 do plano)

- [x] Contribuições de terceiros identificadas (seção 3).
- [x] Licenças de terceiros verificadas (`inventario_dependencias.md`).
- [x] Nenhuma credencial versionada (ver `auditoria_codigo.md`).
- [ ] Prova de que as três identidades de autor pertencem ao titular.
- [ ] Orientação jurídica sobre o uso de IA.
- [x] Conteúdo de terceiros (hero e cartazes) removido do app (2026-12-11).
- [ ] Decisão sobre a Edge Function `entregas` e a ponte do Atlas.
