-- 마이그레이션 013 검증 (로컬 복제 DB 전용 — 운영 DB에서 실행 금지)
-- 성공 시 마지막 줄 'ALL 013 TESTS PASSED'
\set QUIET on
create temp table t_ctx (k text primary key, v text);
grant all on t_ctx to anon;

-- 요청 흉내: 메서드·경로·IP
create or replace function pg_temp.req(m text, p text, ip text) returns void language sql as $$
  select set_config('request.method', m, false), set_config('request.path', p, false),
         set_config('request.headers', case when ip is null then '{}' else json_build_object('x-forwarded-for', ip || ', 10.0.0.1')::text end, false);
$$;

-- 관리자 토큰을 먼저 받아 둠 (잠금 시험용)
insert into t_ctx select 'tok', public.admin_login2('test-admin-pass');

set role anon;

-- A. IP별 요청 제한
do $$
declare i int; n int;
begin
  perform pg_temp.req('GET', '/rpc/add_review2', '1.1.1.1');
  for i in 1..50 loop perform public._req_guard(); end loop;          -- 읽기는 항상 통과
  perform pg_temp.req('POST', '/rpc/hot_stats', '1.1.1.1');
  for i in 1..50 loop perform public._req_guard(); end loop;          -- 한도표에 없는 경로 통과
  perform pg_temp.req('POST', '/rpc/add_review2', '1.1.1.1');
  for i in 1..5 loop perform public._req_guard(); end loop;           -- 5번까지 통과
  begin perform public._req_guard(); assert false, 'A1 6번째 리뷰 요청은 막혀야 함';
  exception when raise_exception then assert sqlerrm like '요청이 너무 많아요%', 'A1 안내 문구: ' || sqlerrm; end;
  perform pg_temp.req('POST', '/rpc/add_review2', '2.2.2.2');
  perform public._req_guard();                                         -- A2 다른 IP는 통과
  perform pg_temp.req('POST', '/rpc/delete_review', '1.1.1.1');
  perform public._req_guard();                                         -- A3 종류가 다르면 별도 한도
  perform pg_temp.req('POST', '/rpc/track_event', '3.3.3.3');
  for i in 1..300 loop perform public._req_guard(); end loop;
  begin perform public._req_guard(); assert false, 'A4 조회 기록 301번째';
  exception when raise_exception then assert sqlerrm = 'too many events', 'A4 ' || sqlerrm; end;
  perform pg_temp.req('POST', '/rpc/submit_restaurant', null);        -- A5 IP 헤더 없음 → unknown 으로 묶임
  for i in 1..3 loop perform public._req_guard(); end loop;
  begin perform public._req_guard(); assert false, 'A5 unknown 4번째';
  exception when raise_exception then null; end;
  perform set_config('request.headers', 'not-json', false);           -- A6 헤더 형식 오류 → 막지 않음
  perform public._req_guard();
  perform set_config('request.method', '', false);
  perform set_config('request.path', '', false);
end $$;

-- A7. 전체 1시간 한도 (리뷰 60건): 다른 IP들로 채운 뒤 새 IP도 막힘
reset role;
insert into public.rate_hits (ip, kind) select '9.9.9.' || g, 'review' from generate_series(1, 54) g;  -- 이미 6건 + 54 = 60
set role anon;
do $$
begin
  perform pg_temp.req('POST', '/rpc/add_review2', '4.4.4.4');
  begin perform public._req_guard(); assert false, 'A7 전체 한도';
  exception when raise_exception then null; end;
  perform pg_temp.req('', '', null);
end $$;

-- B. 사진 업로드 전체 한도
do $$
begin
  assert public._upload_quota_ok(), 'B1 처음엔 허용';
end $$;
reset role;
insert into storage.objects (bucket_id, name) select 'photos', 'uploads/t' || g || '.jpg' from generate_series(1, 60) g;
set role anon;
do $$
begin
  assert not public._upload_quota_ok(), 'B2 1시간 60파일이면 거부';
  assert exists (select 1 from pg_policies where schemaname = 'storage' and policyname = 'photos upload to uploads folder'
                 and with_check like '%_upload_quota_ok%'), 'B3 업로드 정책에 한도 포함';
end $$;
reset role;
delete from storage.objects where name like 'uploads/t%';

-- C. 관리자 잠금: 실패 30회면 비밀번호 로그인은 잠기지만 로그인된 토큰은 계속 동작
insert into public.admin_attempts (ok) select false from generate_series(1, 29);
set role anon;
do $$
declare tok text := (select v from t_ctx where k = 'tok');
begin
  assert public.admin_login2('test-admin-pass') is not null, 'C1 실패 29회까지는 로그인 가능';
  assert public.admin_login2('wrong') is null, 'C2 30번째 실패 기록';
  begin perform public.admin_login2('test-admin-pass'); assert false, 'C3 잠금';
  exception when raise_exception then assert sqlerrm like '%10분 후%', 'C3 ' || sqlerrm; end;
  assert public.admin_login(tok), 'C4 잠금 중에도 로그인된 토큰은 통과';
  assert (select count(*) from public.admin_list_pending(tok)) >= 0, 'C5 잠금 중 관리 기능 사용';
end $$;
reset role;
delete from public.admin_attempts;

-- D. 효과 없는 정책 정리
do $$ begin
  assert not exists (select 1 from pg_policies where tablename = 'restaurants' and policyname = 'add restaurants'), 'D1';
end $$;

delete from public.rate_hits;
select 'ALL 013 TESTS PASSED';
