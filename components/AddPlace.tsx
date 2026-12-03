"use client";
import { useEffect, useRef, useState } from "react";
import { addRestaurant } from "@/lib/data";
import { AREAS, CATEGORIES, PRICES, RADIUS_KM, catMeta, type AreaKey } from "@/lib/config";
import { distanceKm, formatKm, fromHq } from "@/lib/geo";
import { track } from "@/lib/track";

type Place = { name: string; road: string | null; jibun: string | null; phone: string | null; lat: number; lng: number;
  category: string; sub: string; kakaoCategory: string; placeUrl: string | null };

export type Picked = { lat: number; lng: number; src: "map" | "kakao" | "addr" };

declare global { interface Window { daum: any; kakao: any } }

/** 카카오 우편번호 서비스 — 키 없이 무료로 쓰는 도로명 주소 검색 (2026.12부터 t1.kakaocdn.net 주소 사용) */
function loadPostcode(): Promise<any> {
  const lib = () => (window.kakao?.Postcode ? window.kakao : window.daum?.Postcode ? window.daum : null);
  return new Promise((resolve, reject) => {
    if (lib()) return resolve(lib());
    const s = document.createElement("script");
    s.src = "https://t1.kakaocdn.net/mapjsapi/bundle/postcode/prod/postcode.v2.js";
    s.onload = () => (lib() ? resolve(lib()) : reject(new Error("주소 검색을 불러오지 못했어요")));
    s.onerror = () => reject(new Error("주소 검색을 불러오지 못했어요"));
    document.head.appendChild(s);
  });
}

const norm = (t: string) => t.replace(/\s|점$|본점$|청라|\(.*?\)/g, "").toLowerCase();

function nearestArea(lat: number, lng: number): AreaKey {
  let best: AreaKey = "etc";
  let bestD = 1.5; // 1.5km 이내 권역만 매칭
  (Object.keys(AREAS) as AreaKey[]).filter((k) => k !== "etc").forEach((k) => {
    const d = distanceKm(lat, lng, AREAS[k].lat, AREAS[k].lng);
    if (d < bestD) { bestD = d; best = k; }
  });
  return best;
}

export default function AddPlace(props: {
  picked: Picked | null;
  setPicked: (p: Picked | null) => void;
  onCancel: () => void;
  onDone: (id: string) => void;
  isAdmin?: boolean;
  onPickOnMap?: () => void;
  existingNames?: string[];
}) {
  const { picked, setPicked, onCancel, onDone, existingNames = [], isAdmin = false, onPickOnMap } = props;
  const [submitted, setSubmitted] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [category, setCategory] = useState<string>("한식");
  const [address, setAddress] = useState("");
  const [addressDetail, setAddressDetail] = useState("");
  const [jibun, setJibun] = useState("");
  const [subcategory, setSubcategory] = useState("");
  const [hours, setHours] = useState("");
  const [phone, setPhone] = useState("");
  const [parking, setParking] = useState("");
  const [lunch, setLunch] = useState(true);
  const [dinner, setDinner] = useState(true);
  const [signature, setSignature] = useState("");
  const [price, setPrice] = useState(2);
  const [description, setDescription] = useState("");
  const [tags, setTags] = useState("");
  const [room, setRoom] = useState(false);
  const [vip, setVip] = useState(false);
  const [group, setGroup] = useState(false);
  const [by, setBy] = useState("");
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Place[] | null>(null);
  const [nameSearch, setNameSearch] = useState<boolean | null>(null);
  const [searching, setSearching] = useState(false);
  const [kakaoUrl, setKakaoUrl] = useState<string | null>(null);
  const [postOpen, setPostOpen] = useState(false);
  const [locMsg, setLocMsg] = useState("");
  const postRef = useRef<HTMLDivElement>(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    try { setBy(localStorage.getItem("cnmap.nickname") ?? ""); } catch {}
    fetch("/api/places?status=1").then((r) => r.json()).then((j) => setNameSearch(!!j.nameSearch)).catch(() => setNameSearch(false));
  }, []);

  const dup = name.trim().length >= 2 && existingNames.some((n) => norm(n) === norm(name) || norm(n).includes(norm(name)) && norm(name).length >= 3);

  const search = async () => {
    if (!query.trim()) return;
    setErr(""); setSearching(true);
    try {
      const j = await (await fetch(`/api/places?q=${encodeURIComponent(query.trim())}`)).json();
      setResults(j.places ?? []);
      if (j.error) setErr(j.error);
    } catch { setErr("검색에 실패했어요"); } finally { setSearching(false); }
  };

  const choosePlace = (p: Place) => {
    setName(p.name);
    setAddress(p.road ?? ""); setJibun(p.jibun ?? ""); setAddressDetail("");
    if (p.phone) setPhone(p.phone);
    if ((CATEGORIES as readonly string[]).includes(p.category)) setCategory(p.category);
    setSubcategory(p.sub.slice(0, 30));
    setKakaoUrl(p.placeUrl);
    setPicked({ lat: p.lat, lng: p.lng, src: "kakao" });
    setLocMsg("카카오 장소 좌표로 위치를 지정했어요.");
    setResults(null); setQuery("");
  };

  const geocode = async (addr: string) => {
    try {
      const r = await fetch(`/api/places?addr=${encodeURIComponent(addr)}`);
      if (!r.ok) throw new Error();
      const j = await r.json();
      setPicked({ lat: j.lat, lng: j.lng, src: j.precise ? "kakao" : "addr" });
      setLocMsg(j.precise ? "주소 좌표로 위치를 지정했어요." : "주소 근처로 핀을 찍었어요. 실제 위치와 다르면 지도를 눌러 옮겨주세요.");
    } catch { setLocMsg("주소로 위치를 찾지 못했어요. 지도를 눌러 위치를 지정해 주세요."); }
  };

  const openPostcode = async () => {
    setErr(""); setPostOpen(true);
    try {
      const daum = await loadPostcode();
      new daum.Postcode({
        width: "100%", height: "100%", animation: true,
        oncomplete: (d: any) => {
          const road = d.roadAddress || d.autoRoadAddress || "";
          setAddress(road);
          setJibun(d.jibunAddress || d.autoJibunAddress || "");
          if (d.buildingName) setAddressDetail(d.buildingName);
          setPostOpen(false);
          if (road) geocode(road);
        },
      }).embed(postRef.current, { q: address || "", autoClose: true });
    } catch (e: any) { setErr(e.message); setPostOpen(false); }
  };

  const dist = picked ? fromHq(picked.lat, picked.lng) : null;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr("");
    if (!picked) return setErr("지도를 클릭하거나 장소를 검색해 위치를 지정해 주세요.");
    if (dist! > RADIUS_KM) return setErr(`HQ 반경 ${RADIUS_KM}km 밖입니다 (${formatKm(dist!)}).`);
    if (!lunch && !dinner) return setErr("점심/저녁 중 하나 이상 선택해 주세요.");
    setBusy(true);
    try {
      const res = await addRestaurant({
        name: name.trim(), category, subcategory: subcategory.trim() || null, area: nearestArea(picked.lat, picked.lng),
        address: address.trim() || null, address_detail: addressDetail.trim() || null, jibun_address: jibun.trim() || null,
        address_note: null, hours: hours.trim() || null, phone: phone.trim() || null, parking: parking.trim() || null,
        meal_times: [lunch && "lunch", dinner && "dinner"].filter(Boolean) as string[],
        lat: picked.lat, lng: picked.lng, signature: signature.trim() || null, price_level: price,
        description: description.trim() || null,
        tags: tags.split(/[,#\s]+/).map((t) => t.trim()).filter(Boolean).slice(0, 10),
        has_private_room: room, good_for_vip: vip, good_for_group: group, location_verified: picked.src === "kakao",
        kakao_place_url: kakaoUrl,
        created_by: by.trim().slice(0, 20) || "익명",
      });
      setPicked(null);
      if (res.status === "approved") onDone(res.id);
      else { track("submit"); setSubmitted(name.trim()); }
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  };

  if (submitted) return (
    <div className="form add submitted">
      <div className="submitted-icon">📨</div>
      <h2>등록 신청 완료!</h2>
      <p><b>{submitted}</b>을(를) 보내주셔서 고마워요.<br />관리자가 확인한 뒤 지도에 표시돼요.</p>
      <div className="row">
        <button type="button" className="btn" onClick={onCancel}>목록으로</button>
        <button type="button" className="btn accent" onClick={() => { setSubmitted(null); setName(""); setAddress(""); setJibun(""); setAddressDetail(""); setPhone(""); setSubcategory(""); setSignature(""); setDescription(""); setTags(""); setKakaoUrl(null); }}>하나 더 추가</button>
      </div>
    </div>
  );

  return (
    <form className="form add" onSubmit={submit}>
      <button type="button" className="back" onClick={onCancel}>← 취소</button>
      <div className="form-title"><h2>맛집 추가</h2>{!isAdmin && <span className="pill pending-pill">관리자 승인 후 공개</span>}</div>

      <section className="finder">
        {nameSearch && (
          <>
            <div className="finder-title">🔎 가게 이름으로 찾기 <span className="muted small">— 고르면 주소·전화·위치가 자동 입력돼요</span></div>
            <div className="row">
              <input placeholder="예: 청라 스시, 강선생 냉면" value={query} onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); search(); } }} />
              <button type="button" className="btn primary" onClick={search} disabled={searching}>{searching ? "찾는 중" : "검색"}</button>
            </div>
            {results && (
              <ul className="kakao-results">
                {results.length === 0 && <li className="muted small pad-sm">HQ 반경 10km 안에서 찾지 못했어요. 아래 주소 검색을 써보세요.</li>}
                {results.map((p) => (
                  <li key={`${p.lat},${p.lng},${p.name}`}>
                    <button type="button" onClick={() => choosePlace(p)}>
                      <strong>{p.name}</strong>
                      <span className="muted small">{p.road || p.jibun} · {p.kakaoCategory.split(" > ").slice(1).join(" > ")}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
        <div className="finder-row">
          <button type="button" className="btn" onClick={openPostcode}>📮 주소 검색으로 입력</button>
          <span className="hint">도로명·건물명으로 찾아 누르면 주소가 바로 들어가요</span>
        </div>
        {postOpen && (
          <div className="postcode">
            <div className="postcode-bar"><b>주소 검색</b><button type="button" className="link" onClick={() => setPostOpen(false)}>닫기</button></div>
            <div ref={postRef} className="postcode-frame" />
          </div>
        )}
      </section>

      <div className={`pick-hint${picked ? " done" : ""}`}>
        {picked
          ? <>📍 위치 지정됨 · HQ에서 {formatKm(dist!)} {dist! > RADIUS_KM && <b className="err">(반경 밖)</b>} <span className="muted">{locMsg || "— 지도를 다시 누르면 변경"}</span></>
          : <>👉 위에서 검색하거나 지도에서 식당 위치를 눌러주세요</>}
        {onPickOnMap && <button type="button" className="btn sm pick-map-btn" onClick={onPickOnMap}>🗺️ 지도에서 {picked ? "위치 다시 고르기" : "직접 고르기"}</button>}
      </div>

      <label>상호명*<input required maxLength={60} value={name} onChange={(e) => setName(e.target.value)} /></label>
      {dup && <p className="warn-line">⚠️ 비슷한 이름의 가게가 이미 있어요. 목록에서 먼저 확인해 주세요.</p>}
      <div className="row">
        <label>음식 종류*
          <select value={category} onChange={(e) => setCategory(e.target.value)}>{CATEGORIES.map((c) => <option key={c} value={c}>{catMeta(c).emoji} {c}</option>)}</select>
        </label>
        <label>세부 종류<input maxLength={30} value={subcategory} onChange={(e) => setSubcategory(e.target.value)} placeholder={catMeta(category).hint} /></label>
      </div>
      <label>금액대 (1인)*
        <div className="prices">
          {PRICES.map((p) => (
            <button type="button" key={p.level} className={price === p.level ? "on" : ""} onClick={() => setPrice(p.level)}><b>{p.label}</b><small>{p.range}</small></button>
          ))}
        </div>
      </label>
      <div className="checks">
        <label><input type="checkbox" checked={lunch} onChange={(e) => setLunch(e.target.checked)} /> ☀️ 점심 추천</label>
        <label><input type="checkbox" checked={dinner} onChange={(e) => setDinner(e.target.checked)} /> 🌙 저녁 추천</label>
      </div>
      <fieldset className="box">
        <legend>🚗 내비 입력용 주소</legend>
        <label>도로명 주소<input maxLength={120} value={address} onChange={(e) => setAddress(e.target.value)} placeholder="예: 인천 서구 청라에메랄드로 79" /></label>
        <div className="row">
          <label>층·호수<input maxLength={80} value={addressDetail} onChange={(e) => setAddressDetail(e.target.value)} placeholder="예: 1층 101호" /></label>
          <label>지번<input maxLength={120} value={jibun} onChange={(e) => setJibun(e.target.value)} placeholder="예: 청라동 165-11" /></label>
        </div>
        <label>주차<input maxLength={60} value={parking} onChange={(e) => setParking(e.target.value)} placeholder="예: 건물 지하 2시간 무료" /></label>
      </fieldset>
      <div className="row">
        <label>영업시간<input maxLength={80} value={hours} onChange={(e) => setHours(e.target.value)} placeholder="11:00~21:00" /></label>
        <label>전화<input maxLength={20} value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="032-000-0000" /></label>
      </div>
      <label>대표메뉴<input maxLength={120} value={signature} onChange={(e) => setSignature(e.target.value)} /></label>
      <label>메모<textarea maxLength={500} rows={2} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="예약 팁, 분위기 등" /></label>
      <label>태그<input value={tags} onChange={(e) => setTags(e.target.value)} placeholder="쉼표로 구분 (예: 주차, 예약필수)" /></label>
      <div className="checks">
        <label><input type="checkbox" checked={room} onChange={(e) => setRoom(e.target.checked)} /> 🚪 룸 있음</label>
        <label><input type="checkbox" checked={group} onChange={(e) => setGroup(e.target.checked)} /> 👥 단체/회식</label>
        <label><input type="checkbox" checked={vip} onChange={(e) => setVip(e.target.checked)} /> 👑 접대·VIP</label>
      </div>
      <label>등록자<input maxLength={20} value={by} onChange={(e) => setBy(e.target.value)} placeholder="닉네임" /></label>
      {err && <p className="err">{err}</p>}
      <button className="btn accent wide" disabled={busy}>{busy ? "등록 중…" : isAdmin ? "등록하기 (관리자 · 바로 공개)" : "등록 신청하기"}</button>
    </form>
  );
}
