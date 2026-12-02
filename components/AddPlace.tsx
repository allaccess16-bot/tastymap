"use client";
import { useEffect, useState } from "react";
import { addRestaurant } from "@/lib/data";
import { AREAS, CATEGORIES, HQ, PRICES, RADIUS_KM, catMeta, type AreaKey } from "@/lib/config";
import { distanceKm, formatKm, fromHq } from "@/lib/geo";

const KAKAO_KEY = process.env.NEXT_PUBLIC_KAKAO_JS_KEY;

type KakaoPlace = { place_name: string; road_address_name: string; address_name: string; x: string; y: string; category_name: string; phone?: string };

export type Picked = { lat: number; lng: number; src: "map" | "kakao" };

declare global { interface Window { kakao: any } }

function loadKakao(): Promise<any> {
  return new Promise((resolve, reject) => {
    if (window.kakao?.maps?.services) return resolve(window.kakao);
    const s = document.createElement("script");
    s.src = `https://dapi.kakao.com/v2/maps/sdk.js?appkey=${KAKAO_KEY}&libraries=services&autoload=false`;
    s.onload = () => window.kakao.maps.load(() => resolve(window.kakao));
    s.onerror = () => reject(new Error("카카오 SDK 로드 실패 (도메인 등록 확인)"));
    document.head.appendChild(s);
  });
}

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
}) {
  const { picked, setPicked, onCancel, onDone } = props;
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
  const [results, setResults] = useState<KakaoPlace[]>([]);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => { try { setBy(localStorage.getItem("cnmap.nickname") ?? ""); } catch {} }, []);

  const search = async () => {
    setErr("");
    try {
      const kakao = await loadKakao();
      const ps = new kakao.maps.services.Places();
      ps.keywordSearch(query, (data: KakaoPlace[], status: string) => {
        if (status === kakao.maps.services.Status.OK) setResults(data.slice(0, 8));
        else { setResults([]); setErr("검색 결과가 없습니다."); }
      }, { location: new kakao.maps.LatLng(HQ.lat, HQ.lng), radius: RADIUS_KM * 1000 });
    } catch (e: any) { setErr(e.message); }
  };

  const choose = (p: KakaoPlace) => {
    setName(p.place_name);
    setAddress(p.road_address_name || "");
    setJibun(p.address_name || "");
    if (p.phone) setPhone(p.phone);
    setPicked({ lat: Number(p.y), lng: Number(p.x), src: "kakao" });
    setResults([]);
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
      const id = await addRestaurant({
        name: name.trim(), category, subcategory: subcategory.trim() || null, area: nearestArea(picked.lat, picked.lng),
        address: address.trim() || null, address_detail: addressDetail.trim() || null, jibun_address: jibun.trim() || null,
        address_note: null, hours: hours.trim() || null, phone: phone.trim() || null, parking: parking.trim() || null,
        meal_times: [lunch && "lunch", dinner && "dinner"].filter(Boolean) as string[],
        lat: picked.lat, lng: picked.lng, signature: signature.trim() || null, price_level: price,
        description: description.trim() || null,
        tags: tags.split(/[,#\s]+/).map((t) => t.trim()).filter(Boolean).slice(0, 10),
        has_private_room: room, good_for_vip: vip, good_for_group: group, location_verified: picked.src === "kakao",
        created_by: by.trim().slice(0, 20) || "익명",
      });
      setPicked(null);
      onDone(id);
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="form add" onSubmit={submit}>
      <button type="button" className="back" onClick={onCancel}>← 취소</button>
      <div className="form-title"><h2>맛집 추가</h2></div>

      {KAKAO_KEY && (
        <div className="kakao-search">
          <div className="row">
            <input placeholder="카카오 장소 검색 (예: 청라 스시)" value={query} onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); search(); } }} />
            <button type="button" onClick={search}>검색</button>
          </div>
          {results.length > 0 && (
            <ul className="kakao-results">
              {results.map((p) => (
                <li key={p.x + p.y + p.place_name}>
                  <button type="button" onClick={() => choose(p)}>
                    <strong>{p.place_name}</strong>
                    <span className="muted small">{p.road_address_name || p.address_name} · {p.category_name.split(" > ").slice(-1)[0]}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      <div className={`pick-hint${picked ? " done" : ""}`}>
        {picked
          ? <>📍 위치 지정됨 · HQ에서 {formatKm(dist!)} {dist! > RADIUS_KM && <b className="err">(반경 밖)</b>} <span className="muted">— 지도를 다시 클릭하면 변경</span></>
          : <>👉 오른쪽 지도에서 식당 위치를 클릭하세요{KAKAO_KEY ? " (또는 위에서 검색)" : ""}</>}
      </div>

      <label>상호명*<input required maxLength={60} value={name} onChange={(e) => setName(e.target.value)} /></label>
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
      <button className="btn accent wide" disabled={busy}>{busy ? "등록 중…" : "등록하기"}</button>
    </form>
  );
}
