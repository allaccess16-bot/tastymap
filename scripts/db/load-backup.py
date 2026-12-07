#!/usr/bin/env python3
"""백업 JSON(scripts/backup-public.mjs 결과)을 로컬 복제 DB에 넣는 SQL을 출력합니다.
리뷰 삭제 비밀번호는 실제 해시 대신 테스트용 '1234' 로, 관리자 비밀번호는 'test-admin-pass' 로 넣습니다 (실제 비밀값을 쓰지 않음).
사용: python3 scripts/db/load-backup.py backups/<날짜> | psql -d tastymap_local
"""
import json, sys, os
d = sys.argv[1]
def lit(path):
    s = open(os.path.join(d, path), encoding="utf-8").read()
    assert "$j$" not in s
    return "$j$" + s + "$j$"
print("begin;")
print("insert into public.restaurants select * from json_populate_recordset(null::public.restaurants, %s::json);" % lit("restaurants.json"))
print("insert into public.reviews (id, restaurant_id, nickname, rating, comment, visit_purpose, photo_url, photo_thumb_url, created_at, password_hash) "
      "select id, restaurant_id, nickname, rating, comment, visit_purpose, photo_url, photo_thumb_url, created_at, extensions.crypt('1234', extensions.gen_salt('bf', 4)) "
      "from json_populate_recordset(null::public.reviews, %s::json);" % lit("reviews_public.json"))
print("insert into public.menu_items select * from json_populate_recordset(null::public.menu_items, %s::json);" % lit("menu_items.json"))
print("insert into public.menu_photos select * from json_populate_recordset(null::public.menu_photos, %s::json);" % lit("menu_photos.json"))
print("insert into public.admin_secret(id, pass_hash) values (1, extensions.crypt('test-admin-pass', extensions.gen_salt('bf', 4))) on conflict (id) do update set pass_hash = excluded.pass_hash;")
print("commit;")
