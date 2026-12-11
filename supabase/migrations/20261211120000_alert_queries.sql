-- Data the notify-nearby Edge Function needs (4.4). Only the service role may
-- call these: they expose home locations, which the profiles rules keep
-- private from every signed-in user.

-- The report being announced, with its pet and a plain lat/lng.
create function public.alert_report(p_report_id uuid)
returns table (
  id uuid,
  owner_id uuid,
  status text,
  lat double precision,
  lng double precision,
  pet_name text,
  species text
)
language sql
stable
security invoker
set search_path = public
as $$
  select
    r.id,
    r.owner_id,
    r.status,
    st_y(r.last_seen_location::geometry),
    st_x(r.last_seen_location::geometry),
    p.name,
    p.species
  from public.lost_reports r
  join public.pets p on p.id = r.pet_id
  where r.id = p_report_id;
$$;

-- Users who might be alerted: a home within 5 miles of the report (the most
-- alert_radius_miles allows) and at least one device. The exact per-user
-- radius check, and skipping the owner, happen in _shared/recipients.ts.
create function public.alert_candidates(p_report_id uuid)
returns table (
  user_id uuid,
  home_lat double precision,
  home_lng double precision,
  alert_radius_miles double precision,
  subscriptions jsonb
)
language sql
stable
security invoker
set search_path = public
as $$
  select
    pr.id,
    st_y(pr.home_location::geometry),
    st_x(pr.home_location::geometry),
    pr.alert_radius_miles::double precision,
    jsonb_agg(
      jsonb_build_object(
        'endpoint', s.endpoint,
        'p256dh', s.p256dh,
        'auth', s.auth
      )
      order by s.created_at
    )
  from public.lost_reports r
  join public.profiles pr
    on pr.home_location is not null
    and st_dwithin(pr.home_location, r.last_seen_location, 5 * 1609.344)
  join public.push_subscriptions s on s.user_id = pr.id
  where r.id = p_report_id
  group by pr.id;
$$;

revoke execute on function public.alert_report(uuid)
  from public, anon, authenticated;
revoke execute on function public.alert_candidates(uuid)
  from public, anon, authenticated;
grant execute on function public.alert_report(uuid) to service_role;
grant execute on function public.alert_candidates(uuid) to service_role;
