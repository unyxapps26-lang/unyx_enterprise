-- Horário de pico por empresa/filial (Configurações > Operação).
-- Formato: janelas "HH:MM-HH:MM" separadas por vírgula, ex.: "11:30-14:00, 18:00-20:00".
-- Usado pela regra "Proteger intervalo em horário de pico". Seguro rodar mais de uma vez.

alter table public.operational_settings
  add column if not exists peak_windows text;

do $$ begin
  alter table public.operational_settings
    add constraint operational_settings_peak_windows_format
    check (peak_windows is null or peak_windows ~ '^\s*\d{2}:\d{2}\s*-\s*\d{2}:\d{2}(\s*,\s*\d{2}:\d{2}\s*-\s*\d{2}:\d{2})*\s*$');
exception when duplicate_object then null; end $$;

notify pgrst, 'reload schema';
