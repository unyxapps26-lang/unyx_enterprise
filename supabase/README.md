# Scripts do Supabase

Os scripts são idempotentes (podem rodar mais de uma vez). Para recriar o banco do zero, rode no
SQL Editor nesta ordem:

1. `unyx_enterprise_supabase_schema.sql` (raiz do repositório) e os scripts base desta pasta
   (`onboarding_first_access.sql`, `pos_setup.sql`, `staff_access.sql`, ...).
2. `recovered_db_only_objects_2026-11.sql` — planos, cobrança PIX, admin da plataforma, financeiro,
   estoque, compras, comercial e permissões. Deve rodar **depois** dos scripts base: ele trava
   `update_organization_plan` e reescreve políticas que usam `has_module` / `has_permission`.
3. `schedule_reconciliation.sql` — conferência conforme a escala.
4. `break_already_done_rpc.sql` — "intervalo já feito" (versão de junho).
5. `admin_tools_hardening.sql` — estender teste e liberar módulo pela tela do Admin.
6. `billing_go_live.sql` — liga a cobrança: teste de 14 dias com tudo liberado e bloqueio depois.
7. `trial_lifecycle.sql` — teste só uma vez (dono, e-mail, CNPJ/CPF) e exclusão diária (pg_cron) de quem não aderiu 14 dias após o teste.
8. `operational_settings_peak.sql` — horário de pico usado pela regra de proteção do intervalo.
9. `team_reports_access.sql` — Relatórios › Equipe: dono/admin veem treinamentos e leituras de comunicados da empresa; gerente/supervisor, os da filial.
10. `poster_assets_and_shared_templates.sql` — Editor de cartazes: imagens no Storage (bucket `poster-assets`) e templates compartilhados por filial (admin em qualquer filial; gerente/supervisor só na própria). Sem ele a tela continua funcionando como antes (imagens embutidas, sem templates da filial).
11. `break_without_post.sql` — Controle PDV: registrar o intervalo de quem está sem posto, com o horário real da saída (botão "Registrar intervalo").

`billing_settings.enforce` liga o bloqueio por plano e por falta de pagamento. **Ligado em produção desde 2026-11-30.**
Para desligar em emergência: `update public.billing_settings set enforce = false where id;`
