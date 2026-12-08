-- 013 되돌리기: 012 상태로 (데이터는 그대로, 요청 제한 기록 rate_hits만 삭제)
begin;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'authenticator') then
    execute 'alter role authenticator reset pgrst.db_pre_request';
    perform pg_notify('pgrst', 'reload config');
  end if;
end $$;
drop policy if exists "photos upload to uploads folder" on storage.objects;
create policy "photos upload to uploads folder" on storage.objects
  for insert to anon, authenticated
  with check (
    bucket_id = 'photos'
    and (storage.foldername(name))[1] = 'uploads'
    and lower(storage.extension(name)) in ('jpg','jpeg','webp')
  );
drop function if exists public._upload_quota_ok();
drop function if exists public._req_guard();
drop function if exists public._rate_rule(text);
drop table if exists public.rate_hits;
drop policy if exists "add restaurants" on public.restaurants;
create policy "add restaurants" on public.restaurants for insert with check (source is null);
-- 011 의 _admin_ok 그대로
create or replace function public._admin_ok(p_pass text)
returns boolean language plpgsql security definer set search_path = public, extensions as $$
declare v_ok boolean;
begin
  if (select count(*) from admin_attempts a where not a.ok and a.at > now() - interval '10 minutes') >= 10 then
    raise exception '관리자 로그인 시도가 너무 많습니다. 10분 후 다시 시도하세요';
  end if;
  if left(coalesce(p_pass, ''), 4) = 'tok_' then
    v_ok := exists (select 1 from admin_sessions s
                     where s.token_hash = encode(digest(p_pass, 'sha256'), 'hex') and s.expires_at > now());
    if v_ok then perform set_config('app.actor', 'admin', true); return true; end if;  -- 정상 토큰은 시도 기록 생략
  else
    select s.pass_hash = crypt(coalesce(p_pass, ''), s.pass_hash) into v_ok from admin_secret s where s.id = 1;
    v_ok := coalesce(v_ok, false);
  end if;
  insert into admin_attempts(ok) values (v_ok);
  delete from admin_attempts a where a.at < now() - interval '1 day';
  if v_ok then perform set_config('app.actor', 'admin', true); end if;
  return v_ok;
end $$;
revoke all on function public._admin_ok(text) from public, anon, authenticated;
commit;
