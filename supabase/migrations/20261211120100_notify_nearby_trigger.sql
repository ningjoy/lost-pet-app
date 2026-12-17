-- 4.4: call the notify-nearby Edge Function for every new lost report.
--
-- The function URL and a shared secret live in Vault, so this migration is
-- the same locally and in the hosted project. Set them once per project:
--   select vault.create_secret('<url>/functions/v1/notify-nearby', 'notify_nearby_url');
--   select vault.create_secret('<random string>', 'notify_nearby_secret');
-- (supabase/seed.sql sets local values.) The secret must match the function's
-- NOTIFY_WEBHOOK_SECRET. If either is missing, reports still save; the
-- trigger only logs a warning.

create extension if not exists pg_net with schema extensions;

create function public.notify_nearby_on_report()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  function_url text;
  webhook_secret text;
begin
  select decrypted_secret into function_url
    from vault.decrypted_secrets where name = 'notify_nearby_url';
  select decrypted_secret into webhook_secret
    from vault.decrypted_secrets where name = 'notify_nearby_secret';

  if function_url is null or webhook_secret is null then
    raise warning 'notify-nearby is not configured (Vault secrets missing)';
    return new;
  end if;

  -- Asynchronous: the insert does not wait for the push to be sent.
  perform net.http_post(
    url := function_url,
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-webhook-secret', webhook_secret
    ),
    body := jsonb_build_object(
      'type', 'INSERT',
      'table', tg_table_name,
      'schema', tg_table_schema,
      'record', to_jsonb(new),
      'old_record', null
    ),
    timeout_milliseconds := 10000
  );
  return new;
end;
$$;

revoke execute on function public.notify_nearby_on_report()
  from public, anon, authenticated;

create trigger notify_nearby
  after insert on public.lost_reports
  for each row execute function public.notify_nearby_on_report();
