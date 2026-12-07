-- 010: 관리자 알림용 점검 함수 (예약 작업이 주기적으로 호출 → 카카오톡 '나에게 보내기')
-- 익명 사용자는 호출할 수 없음 (service role / DB 소유자 전용)

create table if not exists public.notify_state (
  key text primary key,
  val text,
  at timestamptz not null default now()
);
alter table public.notify_state enable row level security; -- 정책 없음 + 권한 회수 = API로 접근 불가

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
  v_uv int; v_views int; v_total_uv int;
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

  select max(m) into v_uv_ms from unnest(array[30,50,100,150,200,300,500,1000]) m where m <= v_uv;
  select max(m) into v_total_ms from unnest(array[100,200,300,500,700,1000,1500,2000,3000,5000,10000]) m where m <= v_total_uv;
  select val::int into v_prev_uv_ms from notify_state where key = 'uv_ms:' || v_today;
  select val::int into v_prev_total_ms from notify_state where key = 'total_ms';

  r := r || jsonb_build_object(
    'since', v_since, 'now', v_now,
    'today_visitors', v_uv, 'today_views', v_views, 'total_visitors', v_total_uv,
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

revoke all on public.notify_state from anon, authenticated;
