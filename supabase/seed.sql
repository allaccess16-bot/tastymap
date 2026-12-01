-- 자동 생성: node scripts/gen-seed.mjs (data/seed.json 기준)
-- schema.sql 실행 후 SQL Editor에서 실행하세요. 중복 실행 시 같은 이름은 건너뜁니다.
insert into public.restaurants
  (name, category, area, address, lat, lng, signature, price_level, description, tags, has_private_room, good_for_vip, good_for_group, location_verified, source, created_by)
select * from (values
  ('수란 청라점', '중식', 'lake', '인천 서구 청라동 (CGV 청라 인근)', 37.53044, 126.63664, '고추짜장면, 탕수육', 2, '오픈 키친 중식당. 룸석이 있어 모임에 적합. 주차 공간이 좁고 대기가 있을 수 있음.', array['룸','오픈키친']::text[], true, true, true, false, 'blog.idataground.com/?p=2570', 'seed'),
  ('참치락', '일식', 'lake', '인천 서구 청라동 (CGV 청라 근처)', 37.53345, 126.63927, '참치 스페셜 세트, 참치회', 3, '개별 룸 보유. 무한리필 코스 있음. 저녁 피크에는 예약 권장.', array['룸','예약권장']::text[], true, true, true, false, 'blog.idataground.com/?p=2570', 'seed'),
  ('해미루', '한식', 'east', '인천 서구 청라동 (심곡천 근처)', 37.5399, 126.65845, '불고기만두전골', 2, '회식 장소로 자주 언급되는 전골집.', array['회식','전골']::text[], false, false, true, false, 'blog.idataground.com/?p=2570', 'seed'),
  ('호가화', '중식', 'lake', '인천 서구 청라동 (청라호수공원 근처)', 37.5315, 126.63698, '간짜장, 점심 특선', 1, '넓은 테이블로 단체 모임에 적합. 회전이 빠른 편.', array['점심특선','단체']::text[], false, false, true, false, 'blog.idataground.com/?p=2570', 'seed'),
  ('구수옥', '한식', 'lake', '인천 서구 청라동', 37.53072, 126.64037, '설렁탕, 갈비탕', 1, '24시간 영업. 주차가 편리한 편.', array['24시간','주차편리','해장']::text[], false, false, true, false, 'blog.idataground.com/?p=2570', 'seed'),
  ('준식당', '한식', 'lake', '인천 서구 청라동 (호수공원 인근)', 37.53006, 126.63855, '한식 정식', 2, '정갈한 한식 정식. 대기가 길 수 있음.', array['정식']::text[], false, false, false, false, 'blog.idataground.com/?p=2570', 'seed'),
  ('투파인드피터 청라점', '양식', 'lake', '인천 서구 청라동', 37.53006, 126.6373, '스테이크 정식, 런치 세트', 2, '스테이크 전문. 공간이 작고 다소 시끄러운 편.', array['스테이크','런치세트']::text[], false, false, false, false, 'blog.idataground.com/?p=2570', 'seed'),
  ('화롯가', '고기/구이', 'lake', '인천 서구 청라동 (청라호수공원)', 37.53216, 126.63699, '등심, 살치살', 4, '호수공원 쪽 소고기 구이 맛집. 가격대가 높고 주말 대기가 김.', array['소고기','가격대높음']::text[], false, true, false, false, 'blog.idataground.com/?p=2570', 'seed'),
  ('우사미', '한식', 'lake', '인천 서구 청라동 174-15', 37.53278, 126.63649, '한우불고기, 보양탕', 2, '24시간 영업. 메뉴가 단출하고 단체석은 다소 시끄러울 수 있음.', array['24시간','한우']::text[], false, false, true, false, 'blog.idataground.com/?p=2570', 'seed'),
  ('곱창을굽는남자 청라점', '고기/구이', 'canal', '인천 서구 청라동 (커낼웨이)', 37.53081, 126.64398, '곱창, 막창', 3, '불향 진한 곱창·막창. 가격이 살짝 있고 매운 소스가 강한 편.', array['회식','곱창']::text[], false, false, true, false, 'blog.idataground.com/?p=2570, siksinhot 매거진', 'seed'),
  ('스시카츠', '일식', 'canal', '인천 서구 청라커낼로233번길 15 1층', 37.52935, 126.64363, '숙성회, 스시', 3, '숙성회와 스시 구성이 알찬 초밥집. 11:30~22:00 (브레이크 15:00~17:00).', array['초밥','브레이크타임']::text[], false, true, false, false, 'siksinhot 매거진 7213', 'seed'),
  ('삼대오리 청라본점', '고기/구이', 'canal', '인천 서구 청라동 (커낼웨이 인근)', 37.5293, 126.64365, '오리고기, 점심 특선', 2, '넓은 홀로 회식·가족모임에 적합. 점심 특선 가성비가 좋다는 평.', array['회식','점심특선','단체']::text[], false, false, true, false, 'siksinhot 매거진 7225', 'seed'),
  ('바다의정석 청라커낼에비뉴점', '해산물', 'canal', '인천 서구 청라동 (커낼에비뉴)', 37.52873, 126.64201, '황제칼국수 (점심특선 9,900원, 사리 무한)', 1, '11:00~22:00. 점심 가성비.', array['점심특선','가성비','칼국수']::text[], false, false, true, false, 'siksinhot 매거진 7225', 'seed'),
  ('한우집투뿔사위 청라점', '고기/구이', 'canal', '인천 서구 청라동', 37.52938, 126.64355, '1++ 한우 (100g 단위)', 3, '합리적인 1++ 한우, 기본 셋팅과 셀프바.', array['한우','회식']::text[], false, true, true, false, 'siksinhot 매거진', 'seed'),
  ('비스트로 페르레이', '양식', 'lake', '인천 서구 크리스탈로 100 3층', 37.52789, 126.6368, '비스트로 코스·파스타', 3, '청라호수공원이 바로 보이는 뷰. 분위기 있는 식사·손님 응대용.', array['호수뷰','분위기']::text[], false, true, false, false, '블로그 후기 (검색 결과)', 'seed'),
  ('구공화로 청라본점', '고기/구이', 'lake', '인천 서구 청라동', 37.53242, 126.63874, '소고기 야키니쿠', 3, '실내가 넓어 단체 모임에 적합.', array['야키니쿠','단체']::text[], false, false, true, false, 'autoreserve.com', 'seed'),
  ('백년갈비 청라점', '고기/구이', 'hq', '인천 서구 청라동', 37.55769, 126.62524, '갈비', 2, '합리적인 가격, 지역 주민 평판이 좋은 갈비집.', array['갈비','회식']::text[], false, false, true, false, 'autoreserve.com', 'seed'),
  ('상무초밥 청라점', '일식', 'hq', '인천 서구 청라동', 37.554, 126.62764, '초밥 세트', 2, '초밥 프랜차이즈. 점심 한 끼로 무난.', array['초밥','점심']::text[], false, false, false, false, 'autoreserve.com', 'seed'),
  ('코스트코 청라점 푸드코트', '분식/간편식', 'costco', '인천 서구 첨단서로 188', 37.53968, 126.61751, '피자, 핫도그, 불고기베이크', 1, 'HQ에서 가까운 간편식. 정기휴무(매월 2·4번째 일요일)·영업시간은 방문 전 확인.', array['간편식','주차']::text[], false, false, false, true, 'OSM 좌표, 나무위키', 'seed'),
  ('이화마라', '중식', 'geomam', '인천 서구 승학로 497 검암프라자 2층', 37.56555, 126.67498, '사골 베이스 마라탕', 1, '검암역 인근 마라탕.', array['마라탕']::text[], false, false, false, true, 'siksinhot 매거진 10261', 'seed'),
  ('두부랑콩비지', '한식', 'geomam', '인천 서구 검암동 (검암역 인근)', 37.56699, 126.67306, '청국장, 순두부', 1, '셀프 반찬바, 진한 국물의 한식집.', array['점심','반찬바']::text[], false, false, false, false, 'siksinhot 매거진 10261', 'seed'),
  ('루원장어마을', '해산물', 'ruwon', '인천 서구 루원시티', 37.52593, 126.67541, '민물장어·갯벌장어 숯불구이', 3, '숯불 장어구이. 보양식·손님 접대용.', array['장어','보양식']::text[], false, true, true, false, 'daangn 로컬프로필', 'seed')
) v(name, category, area, address, lat, lng, signature, price_level, description, tags, has_private_room, good_for_vip, good_for_group, location_verified, source, created_by)
where not exists (select 1 from public.restaurants r where r.name = v.name);
