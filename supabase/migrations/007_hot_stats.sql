-- 🔥 HOT 계산용 집계: 최근 7일 상세 조회수 + 최근 14일 리뷰 수 (승인된 가게만)
create or replace function public.hot_stats()
returns table(restaurant_id uuid, views7 int, reviews14 int)
language sql stable security definer set search_path = public as $$
  with v as (
    select e.restaurant_id, count(*)::int n from events e
    where e.kind = 'place' and e.restaurant_id is not null and e.created_at > now() - interval '7 days'
    group by 1
  ), rv as (
    select r.restaurant_id, count(*)::int n from reviews r
    where r.created_at > now() - interval '14 days' group by 1
  )
  select coalesce(v.restaurant_id, rv.restaurant_id), coalesce(v.n, 0), coalesce(rv.n, 0)
  from v full join rv on rv.restaurant_id = v.restaurant_id
  join restaurants x on x.id = coalesce(v.restaurant_id, rv.restaurant_id) and x.status = 'approved';
$$;
revoke all on function public.hot_stats() from public;
grant execute on function public.hot_stats() to anon, authenticated;
