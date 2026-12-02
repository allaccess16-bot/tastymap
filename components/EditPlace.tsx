"use client";
import { useState } from "react";
import { adminDeleteRestaurant, adminUpdateRestaurant, uploadPhoto } from "@/lib/data";
import { AREAS, CATEGORIES, PRICES, catMeta, type AreaKey } from "@/lib/config";
import type { Restaurant } from "@/lib/types";

type F = Record<string, any>;
const today = () => new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10);

export default function EditPlace({ r, onCancel, onSaved, onDeleted }: {
  r: Restaurant; onCancel: () => void; onSaved: () => void; onDeleted: () => void;
}) {
  const [f, setF] = useState<F>({
    name: r.name, category: r.category, subcategory: r.subcategory ?? "", area: r.area, price_level: r.price_level ?? 2,
    lunch: r.meal_times?.includes("lunch") ?? true, dinner: r.meal_times?.includes("dinner") ?? true,
    address: r.address ?? "", address_detail: r.address_detail ?? "", jibun_address: r.jibun_address ?? "", address_note: r.address_note ?? "",
    parking: r.parking ?? "", hours: r.hours ?? "", phone: r.phone ?? "", signature: r.signature ?? "", description: r.description ?? "",
    tags: (r.tags ?? []).join(", "), has_private_room: r.has_private_room, good_for_vip: r.good_for_vip, good_for_group: r.good_for_group,
    location_verified: r.location_verified, lat: r.lat, lng: r.lng,
    kakao_rating: r.kakao_rating ?? "", kakao_review_count: r.kakao_review_count ?? "", kakao_place_url: r.kakao_place_url ?? "",
  });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [photo, setPhoto] = useState<{ url: string | null; thumb: string | null }>({ url: r.photo_url, thumb: r.photo_thumb_url });
  const [photoBusy, setPhotoBusy] = useState(false);
  const photoChanged = photo.url !== r.photo_url;

  const pickPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]; e.target.value = "";
    if (!file) return;
    setPhotoBusy(true); setErr("");
    try { const u = await uploadPhoto(file); setPhoto({ url: u.url, thumb: u.thumb }); } catch (e: any) { setErr(e.message); } finally { setPhotoBusy(false); }
  };
  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setF((x) => ({ ...x, [k]: e.target.type === "checkbox" ? (e.target as HTMLInputElement).checked : e.target.value }));

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr("");
    if (!f.lunch && !f.dinner) return setErr("점심/저녁 중 하나 이상 선택해 주세요.");
    const kr = f.kakao_rating === "" ? null : Number(f.kakao_rating);
    if (kr != null && (isNaN(kr) || kr < 0 || kr > 5)) return setErr("카카오 평점은 0~5 사이여야 합니다.");
    if (f.kakao_place_url && !/^https:\/\/(place\.)?map\.kakao\.com\//.test(f.kakao_place_url)) return setErr("카카오맵 링크는 https://place.map.kakao.com/… 형식이어야 합니다.");
    const kakaoChanged = kr !== r.kakao_rating || (f.kakao_review_count === "" ? null : Number(f.kakao_review_count)) !== r.kakao_review_count;
    const patch: F = {
      name: f.name.trim(), category: f.category, subcategory: f.subcategory.trim(), area: f.area, price_level: Number(f.price_level),
      meal_times: [f.lunch && "lunch", f.dinner && "dinner"].filter(Boolean),
      address: f.address.trim(), address_detail: f.address_detail.trim(), jibun_address: f.jibun_address.trim(), address_note: f.address_note.trim(),
      parking: f.parking.trim(), hours: f.hours.trim(), phone: f.phone.trim(), signature: f.signature.trim(), description: f.description.trim(),
      tags: f.tags.split(/[,#]+/).map((t: string) => t.trim()).filter(Boolean).slice(0, 10),
      has_private_room: f.has_private_room, good_for_vip: f.good_for_vip, good_for_group: f.good_for_group, location_verified: f.location_verified,
      lat: Number(f.lat), lng: Number(f.lng),
      kakao_rating: kr, kakao_review_count: f.kakao_review_count === "" ? null : Number(f.kakao_review_count),
      kakao_place_url: f.kakao_place_url.trim(),
    };
    if (kakaoChanged) patch.kakao_checked_at = kr == null ? null : today();
    if (photoChanged) { patch.photo_url = photo.url ?? ""; patch.photo_thumb_url = photo.thumb ?? ""; patch.photo_by = photo.url ? "관리자" : ""; }
    if (Number(f.lat) !== r.lat || Number(f.lng) !== r.lng) { patch.drive_min = null; patch.drive_km = null; patch.drive_source = null; }
    setBusy(true);
    try { await adminUpdateRestaurant(r.id, patch); onSaved(); } catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  };

  const remove = async () => {
    if (!confirm(`'${r.name}'과 리뷰 전체를 삭제할까요? 되돌릴 수 없습니다.`)) return;
    setBusy(true);
    try { await adminDeleteRestaurant(r.id); onDeleted(); } catch (e: any) { setErr(e.message); setBusy(false); }
  };

  return (
    <form className="form edit" onSubmit={save}>
      <button type="button" className="back" onClick={onCancel}>← 취소</button>
      <div className="form-title"><span className="pill admin-pill">관리자</span><h2>가게 정보 수정</h2></div>

      <label>상호명<input required maxLength={60} value={f.name} onChange={set("name")} /></label>
      <div className="row">
        <label>음식 종류<select value={f.category} onChange={set("category")}>{CATEGORIES.map((c) => <option key={c} value={c}>{catMeta(c).emoji} {c}</option>)}</select></label>
        <label>세부 종류<input maxLength={30} value={f.subcategory} onChange={set("subcategory")} /></label>
      </div>
      <div className="row">
        <label>금액대<select value={f.price_level} onChange={set("price_level")}>{PRICES.map((p) => <option key={p.level} value={p.level}>{p.label} {p.range}</option>)}</select></label>
        <label>존<select value={f.area} onChange={set("area")}>{(Object.keys(AREAS) as AreaKey[]).map((k) => <option key={k} value={k}>{AREAS[k].emoji} {AREAS[k].label}</option>)}</select></label>
      </div>
      <div className="checks">
        <label><input type="checkbox" checked={f.lunch} onChange={set("lunch")} /> 점심</label>
        <label><input type="checkbox" checked={f.dinner} onChange={set("dinner")} /> 저녁</label>
        <label><input type="checkbox" checked={f.has_private_room} onChange={set("has_private_room")} /> 룸</label>
        <label><input type="checkbox" checked={f.good_for_group} onChange={set("good_for_group")} /> 단체</label>
        <label><input type="checkbox" checked={f.good_for_vip} onChange={set("good_for_vip")} /> 접대·VIP</label>
      </div>

      <fieldset className="box">
        <legend>📷 대표사진</legend>
        <div className="photo-edit">
          {photo.url ? <img src={photo.thumb ?? photo.url} alt="" /> : <span className="photo-empty">사진 없음</span>}
          <div className="photo-edit-actions">
            <label className="btn sm">
              <input type="file" accept="image/*" hidden onChange={pickPhoto} disabled={photoBusy} />
              {photoBusy ? "올리는 중…" : photo.url ? "사진 교체" : "사진 올리기"}
            </label>
            {photo.url && <button type="button" className="btn sm danger" onClick={() => setPhoto({ url: null, thumb: null })}>사진 내리기</button>}
          </div>
        </div>
        {photoChanged && <p className="hint">저장을 눌러야 반영돼요.</p>}
        {r.photo_by && !photoChanged && <p className="hint">올린 사람: {r.photo_by}</p>}
      </fieldset>

      <fieldset className="box">
        <legend>⭐ 카카오맵 평점 (참고용, 5점 만점)</legend>
        <div className="row">
          <label>평점<input type="number" step="0.1" min="0" max="5" value={f.kakao_rating} onChange={set("kakao_rating")} placeholder="4.3" /></label>
          <label>리뷰 수<input type="number" min="0" value={f.kakao_review_count} onChange={set("kakao_review_count")} placeholder="120" /></label>
        </div>
        <label>카카오맵 링크<input value={f.kakao_place_url} onChange={set("kakao_place_url")} placeholder="https://place.map.kakao.com/12345" /></label>
        <p className="hint">카카오맵 앱/웹에서 확인한 값을 입력하면 확인 날짜가 함께 저장됩니다.</p>
      </fieldset>

      <fieldset className="box">
        <legend>🚗 주소</legend>
        <label>도로명 주소<input maxLength={120} value={f.address} onChange={set("address")} /></label>
        <div className="row">
          <label>건물·층·호<input maxLength={80} value={f.address_detail} onChange={set("address_detail")} /></label>
          <label>지번<input maxLength={120} value={f.jibun_address} onChange={set("jibun_address")} /></label>
        </div>
        <label>주소 메모<input maxLength={120} value={f.address_note} onChange={set("address_note")} placeholder="주소 미확인 시 안내" /></label>
        <label>주차<input maxLength={60} value={f.parking} onChange={set("parking")} /></label>
        <div className="row">
          <label>위도<input type="number" step="0.00001" value={f.lat} onChange={set("lat")} /></label>
          <label>경도<input type="number" step="0.00001" value={f.lng} onChange={set("lng")} /></label>
        </div>
        <label className="inline"><input type="checkbox" checked={f.location_verified} onChange={set("location_verified")} /> 위치 확인됨</label>
        <p className="hint">좌표를 바꾸면 이동시간이 비워집니다. 관리자 메뉴의 ‘빈 항목만’으로 다시 계산하세요.</p>
      </fieldset>

      <div className="row">
        <label>영업시간<input maxLength={80} value={f.hours} onChange={set("hours")} /></label>
        <label>전화<input maxLength={20} value={f.phone} onChange={set("phone")} /></label>
      </div>
      <label>대표메뉴<input maxLength={120} value={f.signature} onChange={set("signature")} /></label>
      <label>메모<textarea maxLength={500} rows={2} value={f.description} onChange={set("description")} /></label>
      <label>태그<input value={f.tags} onChange={set("tags")} /></label>

      {err && <p className="err">{err}</p>}
      <button className="btn primary wide" disabled={busy}>{busy ? "저장 중…" : "저장"}</button>
      <button type="button" className="btn danger wide" disabled={busy} onClick={remove}>가게 삭제</button>
    </form>
  );
}
