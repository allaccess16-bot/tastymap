-- 🔥 HOT 계산용 집계: 최근 7일 상세 조회수 + 최근 14일 리뷰 수 (승인된 가게만)
create or replace function public.hot_stats()
returns table(restaurant_id uuid, views7 int, reviews14 int)
language sql stable security definer set search_path = public as $$
  with v as (
    select e.restaurant_id, count(*)::int as n from events e
    where e.kind = 'place' and e.restaurant_id is not null and e.at > now() - interval '7 days'
    group by e.restaurant_id
  ), r as (
    select rv.restaurant_id, count(*)::int as n from reviews rv
    where rv.created_at > now() - interval '14 days'
    group by rv.restaurant_id
  )
  select coalesce(v.restaurant_id, r.restaurant_id), coalesce(v.n, 0), coalesce(r.n, 0)
  from v full outer join r on r.restaurant_id = v.restaurant_id
  join restaurants x on x.id = coalesce(v.restaurant_id, r.restaurant_id) and x.status = 'approved';
$$;
revoke all on function public.hot_stats() from public;
grant execute on function public.hot_stats() to anon, authenticated;
