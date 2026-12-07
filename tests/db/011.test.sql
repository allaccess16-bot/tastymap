-- 마이그레이션 011 검증 (로컬 복제 DB 전용 — 운영 DB에서 실행 금지: 테스트 데이터를 넣었다가 지움)
-- 실행: psql -v ON_ERROR_STOP=1 -d tastymap_local -f tests/db/011.test.sql   (성공 시 마지막에 'ALL 011 TESTS PASSED')
\set QUIET on
create temp table t_ctx (k text primary key, v text);
grant all on t_ctx to anon;

-- 준비: 승인 가게 1곳, 대기 가게 1곳
do $$
declare a uuid; p uuid;
begin
  select id into a from restaurants where status = 'approved' order by name limit 1;
  insert into restaurants (name, category, lat, lng, status) values ('테스트대기가게', '한식', 37.55, 126.63, 'pending') returning id into p;
  insert into t_ctx values ('approved', a), ('pending', p);
end $$;

set role anon;

-- A. 세션 토큰
do $$
declare tok text; ok boolean;
begin
  assert public.admin_login2('wrong') is null, 'A1 틀린 비밀번호 → null';
  tok := public.admin_login2('test-admin-pass');
  assert tok like 'tok\_%' and length(tok) = 68, 'A2 토큰 형식';
  assert public.admin_login(tok), 'A3 기존 admin_login 에 토큰 → true (하위 호환)';
  assert public.admin_login('test-admin-pass'), 'A4 기존 비밀번호 로그인 유지';
  assert public.admin_login2(tok) is null, 'A5 토큰으로 새 토큰 발급 불가';
  assert not public.admin_login('tok_' || repeat('0', 64)), 'A6 위조 토큰 거부';
  begin perform public.admin_change_password(tok, 'new-password-123'); assert false, 'A7';
  exception when raise_exception then assert sqlerrm like '%현재 비밀번호%', 'A7 토큰으로 비밀번호 변경 불가: ' || sqlerrm; end;
  insert into t_ctx values ('tok', tok);
end $$;
do $$
begin
  begin perform 1 from public.admin_sessions; assert false, 'A8';
  exception when insufficient_privilege then null; end;
  begin perform 1 from public.admin_audit; assert false, 'A9';
  exception when insufficient_privilege then null; end;
end $$;

-- B. 리뷰 삭제 시도 제한
do $$
declare rid uuid; i int;
begin
  select id into rid from reviews order by created_at limit 1;
  for i in 1..5 loop assert not public.delete_review(rid, 'bad' || i), 'B1 틀린 비번 false'; end loop;
  begin perform public.delete_review(rid, '1234'); assert false, 'B2 6번째는 막혀야 함';
  exception when raise_exception then assert sqlerrm like '%1시간 후%', 'B2 ' || sqlerrm; end;
  insert into t_ctx values ('locked_review', rid);
end $$;
do $$
declare rid uuid;
begin
  select id into rid from reviews where id::text <> (select v from t_ctx where k = 'locked_review') order by created_at limit 1;
  assert not public.delete_review(rid, 'bad'), 'B3 다른 리뷰는 영향 없음';
  assert public.delete_review(rid, '1234'), 'B4 맞는 비번으로 삭제';
  insert into t_ctx values ('deleted_review', rid);
end $$;

-- C. 승인 상태 확인
do $$
declare p uuid := (select v::uuid from t_ctx where k = 'pending'); a uuid := (select v::uuid from t_ctx where k = 'approved'); nid uuid;
  base text := 'https://mjuamaqrynqdciwpcyje.supabase.co/storage/v1/object/public/photos/uploads/';
begin
  begin perform public.add_review2(p, '테스터', 5, '좋아요', '', '1234', '', ''); assert false, 'C1';
  exception when raise_exception then assert sqlerrm like '%찾을 수 없%', 'C1 대기 가게 리뷰 차단: ' || sqlerrm; end;
  assert not public.set_photo_if_empty(p, base || 'x.jpg', base || 'x_t.jpg', '테스터'), 'C2 대기 가게 대표사진 차단';
  nid := public.add_review2(a, '테스터C', 6, '맛있어요', '', '1234', '', '');
  assert nid is not null, 'C3 승인 가게 리뷰 정상';
  begin perform public.add_review(a, '옛함수', 5, 'x', '', '1234'); assert false, 'C4';
  exception when insufficient_privilege then null; end;
end $$;

-- D. 메뉴 중복
do $$
declare a uuid := (select v::uuid from t_ctx where k = 'approved'); n int; existing text;
begin
  n := public.add_menu_items(a, '[{"name":"테스트 국수","price":"8000"},{"name":"테스트국수","price":"9000"},{"name":"TEST 국수 ","price":"1"},{"name":"test국수"}]'::jsonb, '테스터');
  assert n = 2, 'D1 같은 요청 안 중복 제거 (공백·대소문자 무시): ' || n;
  assert (select price from menu_items where restaurant_id = a and name = '테스트 국수') = 8000, 'D2 처음 나온 항목 유지';
  n := public.add_menu_items(a, '[{"name":"테스트국수"},{"name":"새 메뉴 X"}]'::jsonb, '테스터');
  assert n = 1, 'D3 이미 있는 메뉴는 건너뜀: ' || n;
  select name into existing from menu_items where restaurant_id = a and name not like '%국수%' and name <> '새 메뉴 X' limit 1;
  begin perform public.admin_update_menu_item((select v from t_ctx where k = 'tok'), (select id from menu_items where restaurant_id = a and name = '새 메뉴 X'), existing, 1000, null, false); assert false, 'D4';
  exception when raise_exception then assert sqlerrm like '%같은 이름%', 'D4 관리자 이름 변경 충돌 안내: ' || sqlerrm; end;
end $$;

-- E. HOT 조회수
reset role;
do $$
declare a uuid := (select v::uuid from t_ctx where k = 'approved'); v1 uuid := gen_random_uuid(); v2 uuid := gen_random_uuid();
begin
  delete from events;
  insert into events (visitor, kind, restaurant_id, at)
  select v1, 'place', a, now() - interval '1 minute' * g from generate_series(1, 30) g;           -- 같은 사람 30번 (같은 날)
  insert into events (visitor, kind, restaurant_id, at) values (v1, 'place', a, now() - interval '2 days'), (v2, 'place', a, now());
  assert (select views7 from public.hot_stats() where restaurant_id = a) = 3, 'E1 방문자·날짜당 1회: ' || (select views7 from public.hot_stats() where restaurant_id = a);
end $$;

-- F. 감사 로그
set role anon;
do $$
declare a uuid := (select v::uuid from t_ctx where k = 'approved'); tok text := (select v from t_ctx where k = 'tok');
begin
  assert public.admin_update_restaurant(tok, a, '{"phone":"032-000-0000"}'::jsonb), 'F1 관리자 수정';
end $$;
reset role;
do $$
declare a uuid := (select v::uuid from t_ctx where k = 'approved'); x record;
begin
  select * into x from admin_audit where table_name = 'restaurants' and row_id = a and action = 'UPDATE' order by id desc limit 1;
  assert x.actor = 'admin', 'F2 관리자 표시: ' || coalesce(x.actor, 'null');
  assert x.changed = '{"phone":"032-000-0000"}'::jsonb, 'F3 바뀐 칸만: ' || x.changed::text;
  select * into x from admin_audit where table_name = 'reviews' and action = 'DELETE' and row_id = (select v::uuid from t_ctx where k = 'deleted_review');
  assert x.actor = 'public' and not (x.old_row ? 'password_hash') and x.old_row ? 'comment', 'F4 일반 삭제 기록, 비번 해시 제외';
  assert exists (select 1 from admin_audit where table_name = 'restaurants' and action = 'INSERT' and row_id = (select v::uuid from t_ctx where k = 'pending')), 'F5 가게 등록 기록';
end $$;

-- 정리: 테스트로 넣은 것 제거
reset role;
delete from menu_items where created_by = '테스터';
delete from reviews where nickname = '테스터C';
delete from restaurants where name = '테스트대기가게';
select 'ALL 011 TESTS PASSED';
