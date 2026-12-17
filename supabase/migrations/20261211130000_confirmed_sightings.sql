-- 7.4: the confirmed sightings of a report with a plain lat/lng, for the
-- update-search-area Edge Function. Service role only, like the notify-nearby
-- queries: the function runs on the server and needs no user session.
create function public.confirmed_sightings(p_report_id uuid)
returns table (
  lat double precision,
  lng double precision,
  seen_at timestamptz
)
language sql
stable
security invoker
set search_path = public
as $$
  select
    st_y(s.location::geometry),
    st_x(s.location::geometry),
    s.seen_at
  from public.sightings s
  where s.report_id = p_report_id
    and s.status = 'confirmed'
  order by s.seen_at;
$$;

revoke execute on function public.confirmed_sightings(uuid)
  from public, anon, authenticated;
grant execute on function public.confirmed_sightings(uuid) to service_role;
