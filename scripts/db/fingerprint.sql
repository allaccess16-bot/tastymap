-- 스키마 지문 (함수 본문은 주석·공백을 지운 뒤 md5): 운영 DB(Supabase SQL Editor/MCP)와 로컬 재구성 DB에서 똑같이 실행해 결과를 비교합니다
select 'fn' k, p.proname || '(' || pg_get_function_identity_arguments(p.oid) || ')' n,
       md5(regexp_replace(regexp_replace(pg_get_functiondef(p.oid), '--[^\n]*', '', 'g'), '\s+', ' ', 'g')) || ' secdef=' || p.prosecdef || ' anon=' || has_function_privilege('anon', p.oid, 'execute') v
  from pg_proc p join pg_namespace s on s.oid = p.pronamespace where s.nspname = 'public'
union all
select 'col', table_name || '.' || column_name, data_type || ' null=' || is_nullable || ' def=' || coalesce(column_default, '')
  from information_schema.columns where table_schema = 'public'
union all
select 'pol', tablename || '.' || policyname, cmd || ' ' || array_to_string(roles, ',') || ' ' || coalesce(qual, '') || ' ' || coalesce(with_check, '')
  from pg_policies where schemaname = 'public'
union all
select 'idx', indexname, md5(indexdef) from pg_indexes where schemaname = 'public'
union all
select 'con', conrelid::regclass::text || '.' || conname, md5(pg_get_constraintdef(oid)) from pg_constraint where connamespace = 'public'::regnamespace
union all
select 'trg', event_object_table || '.' || trigger_name, action_timing || ' ' || event_manipulation from information_schema.triggers where trigger_schema = 'public'
union all
select 'grant', table_name || ':' || grantee, string_agg(privilege_type, ',' order by privilege_type)
  from information_schema.role_table_grants where table_schema = 'public' and grantee in ('anon', 'authenticated') group by table_name, grantee
order by 1, 2;
