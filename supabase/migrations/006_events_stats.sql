-- 006: 방문 통계 — tastymap 프로젝트에는 적용 완료
-- 개인정보 없음: 브라우저별 무작위 ID(localStorage)만 저장, IP·기기정보 저장 안 함
alter table public.admin_attempts add column if not exists id bigint generated always as identity primary key;

create table if not exists public.events (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  visitor uuid not null,
  kind text not null check (kind in ('view','place','share','recommend','review','submit')),
  restaurant_id uuid references public.restaurants(id) on delete set null,
  src text check (char_length(src) <= 20),
  mobile boolean
);
create index if not exists events_at_idx on public.events (at desc);
create index if not exists events_restaurant_idx on public.events (restaurant_id) where restaurant_id is not null;
alter table public.events enable row level security;
revoke all on public.events from anon, authenticated;

create or replace function public.track_event(p_visitor uuid, p_kind text, p_restaurant uuid default null, p_src text default null, p_mobile boolean default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from events where visitor = p_visitor and at > now() - interval '1 minute') >= 60 then return; end if;
  insert into events (visitor, kind, restaurant_id, src, mobile)
  values (p_visitor, p_kind, p_restaurant, left(nullif(p_src, ''), 20), p_mobile);
end $$;
revoke all on function public.track_event(uuid, text, uuid, text, boolean) from public;
grant execute on function public.track_event(uuid, text, uuid, text, boolean) to anon, authenticated;

create or replace function public.admin_stats(p_pass text)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare today date := (now() at time zone 'Asia/Seoul')::date; res jsonb;
begin
  if not _admin_ok(p_pass) then return null; end if;
  select jsonb_build_object(
    'live', (select count(distinct visitor) from events where at > now() - interval '5 minutes'),
    'today_visitors', (select count(distinct visitor) from events where (at at time zone 'Asia/Seoul')::date = today),
    'today_views', (select count(*) from events where kind = 'view' and (at at time zone 'Asia/Seoul')::date = today),
    'total_visitors', (select count(distinct visitor) from events),
    'total_views', (select count(*) from events where kind = 'view'),
    'total_place_views', (select count(*) from events where kind = 'place'),
    'shares', (select count(*) from events where kind = 'share'),
    'recommends', (select count(*) from events where kind = 'recommend'),
    'mobile_ratio', (select round(100.0 * count(*) filter (where mobile) / nullif(count(*), 0)) from events where kind = 'view'),
    'since', (select min(at) from events),
    'daily', (select coalesce(jsonb_agg(jsonb_build_object('d', d, 'visitors', v, 'views', w) order by d), '[]'::jsonb) from (
        select g.d::date as d,
          (select count(distinct visitor) from events e where (e.at at time zone 'Asia/Seoul')::date = g.d::date) as v,
          (select count(*) from events e where e.kind = 'view' and (e.at at time zone 'Asia/Seoul')::date = g.d::date) as w
        from generate_series(today - 13, today, interval '1 day') g(d)) t),
    'top_places', (select coalesce(jsonb_agg(jsonb_build_object('name', r.name, 'n', t.n) order by t.n desc), '[]'::jsonb) from (
        select restaurant_id, count(*) as n from events where kind = 'place' and restaurant_id is not null and at > now() - interval '30 days'
        group by restaurant_id order by n desc limit 10) t join restaurants r on r.id = t.restaurant_id),
    'sources', (select coalesce(jsonb_agg(jsonb_build_object('src', s, 'n', n) order by n desc), '[]'::jsonb) from (
        select coalesce(src, 'direct') as s, count(distinct visitor) as n from events where kind = 'view' group by 1) t)
  ) into res;
  return res;
end $$;
revoke all on function public.admin_stats(text) from public;
grant execute on function public.admin_stats(text) to anon, authenticated;
