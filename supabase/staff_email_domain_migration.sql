-- Troca o domínio dos e-mails internos dos fiscais (2026-12-11).
--
-- Era codigo@loja.unyx.app. O domínio unyx.app não é nosso e estava livre para registro: quem o
-- comprasse receberia os e-mails de "esqueci a senha" dos fiscais e tomaria as contas. Agora é
-- codigo@loja.fiscal.unyxdigital.com.br (domínio da empresa, sem caixa de e-mail).
-- Idempotente: só mexe em quem ainda está no domínio antigo.

update auth.users
set email = regexp_replace(email, '\.unyx\.app$', '.fiscal.unyxdigital.com.br'),
    updated_at = now()
where email like '%.unyx.app';

update auth.identities
set identity_data = jsonb_set(
      identity_data,
      '{email}',
      to_jsonb(regexp_replace(identity_data ->> 'email', '\.unyx\.app$', '.fiscal.unyxdigital.com.br'))
    ),
    updated_at = now()
where provider = 'email'
  and identity_data ->> 'email' like '%.unyx.app';

update public.user_profiles
set email = regexp_replace(email, '\.unyx\.app$', '.fiscal.unyxdigital.com.br')
where email like '%.unyx.app';
