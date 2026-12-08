-- 014: 총 방문(같은 사람도 날마다 1회씩 셈) 추가 — 관리자 통계와 카톡 알림 점검 결과에 total_visits
--  누적 방문자(total_visitors) = 한 번이라도 온 사람 수 (그대로)
--  총 방문(total_visits)       = (방문자, 한국 날짜) 쌍의 개수 → 3일 연속 온 1명은 3회
-- 되돌리기: scripts/db/rollback/014_rollback.sql (006·010의 원래 정의로 복원)
begin;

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
    'total_visits', (select count(*) from (select distinct visitor, (at at time zone 'Asia/Seoul')::date from events) x),  -- 같은 사람도 날마다 1회씩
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

create or replace function public.notify_check(p_commit boolean default true)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_since timestamptz;
  v_now timestamptz := now();
  v_today date := (now() at time zone 'Asia/Seoul')::date;
  v_today_start timestamptz := (v_today::timestamp at time zone 'Asia/Seoul');
  v_uv int; v_views int; v_total_uv int; v_total_visits int;
  v_uv_ms int; v_total_ms int;
  v_prev_uv_ms int; v_prev_total_ms int;
  r jsonb := '{}'::jsonb;
begin
  select at into v_since from notify_state where key = 'last_run';
  v_since := coalesce(v_since, v_now - interval '2 hours');

  -- 신규 맛집 (승인 대기 포함)
  r := r || jsonb_build_object('new_places', coalesce((
    select jsonb_agg(jsonb_build_object('name', name, 'category', category, 'status', status, 'by', created_by) order by created_at)
    from restaurants where created_at > v_since), '[]'::jsonb));

  -- 신규 리뷰
  r := r || jsonb_build_object('new_reviews', coalesce((
    select jsonb_agg(jsonb_build_object('place', x.name, 'rating', v.rating) order by v.created_at)
    from reviews v join restaurants x on x.id = v.restaurant_id where v.created_at > v_since), '[]'::jsonb));

  -- 메뉴판 추가된 가게
  r := r || jsonb_build_object('menu_updates', coalesce((
    select jsonb_agg(jsonb_build_object('place', x.name, 'items', m.n))
    from (select restaurant_id, count(*) n from menu_items where created_at > v_since group by 1) m
    join restaurants x on x.id = m.restaurant_id), '[]'::jsonb));

  -- 이번 점검 구간에 조회가 몰린 가게 (8회 이상)
  r := r || jsonb_build_object('hot_places', coalesce((
    select jsonb_agg(jsonb_build_object('place', x.name, 'views', e.n) order by e.n desc)
    from (select restaurant_id, count(*) n from events where kind = 'place' and at > v_since and restaurant_id is not null group by 1 having count(*) >= 8) e
    join restaurants x on x.id = e.restaurant_id), '[]'::jsonb));

  -- 오늘 방문자 / 누적 방문자 + 기록 돌파(마일스톤)
  select count(distinct visitor), count(*) filter (where kind in ('view','place')) into v_uv, v_views from events where at >= v_today_start;
  select count(distinct visitor) into v_total_uv from events;
  select count(*) into v_total_visits from (select distinct visitor, (at at time zone 'Asia/Seoul')::date from events) x;  -- 같은 사람도 날마다 1회씩

  select max(m) into v_uv_ms from unnest(array[30,50,100,150,200,300,500,1000]) m where m <= v_uv;
  select max(m) into v_total_ms from unnest(array[100,200,300,500,700,1000,1500,2000,3000,5000,10000]) m where m <= v_total_uv;
  select val::int into v_prev_uv_ms from notify_state where key = 'uv_ms:' || v_today;
  select val::int into v_prev_total_ms from notify_state where key = 'total_ms';

  r := r || jsonb_build_object(
    'since', v_since, 'now', v_now,
    'today_visitors', v_uv, 'today_views', v_views, 'total_visitors', v_total_uv, 'total_visits', v_total_visits,
    'today_milestone', case when v_uv_ms is not null and v_uv_ms > coalesce(v_prev_uv_ms, 0) then v_uv_ms end,
    'total_milestone', case when v_total_ms is not null and v_total_ms > coalesce(v_prev_total_ms, 0) then v_total_ms end
  );

  if p_commit then
    insert into notify_state(key, val, at) values ('last_run', null, v_now)
      on conflict (key) do update set at = excluded.at;
    if v_uv_ms is not null then
      insert into notify_state(key, val) values ('uv_ms:' || v_today, v_uv_ms::text)
        on conflict (key) do update set val = greatest(notify_state.val::int, excluded.val::int)::text, at = now();
    end if;
    if v_total_ms is not null then
      insert into notify_state(key, val) values ('total_ms', v_total_ms::text)
        on conflict (key) do update set val = greatest(notify_state.val::int, excluded.val::int)::text, at = now();
    end if;
    delete from notify_state where key like 'uv_ms:%' and at < now() - interval '7 days';
  end if;
  return r;
end $$;
revoke all on function public.notify_check(boolean) from public, anon, authenticated;

commit;
