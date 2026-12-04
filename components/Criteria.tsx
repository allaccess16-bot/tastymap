"use client";
import { useMemo, useState } from "react";
import { HOT_RULES, sourceLinks, type HotInfo } from "@/lib/hot";
import { catMeta } from "@/lib/config";
import type { Restaurant } from "@/lib/types";

/** 선정 기준 · 가게별 출처 */
export default function Criteria({ items, hot, initialTab, initialQuery, onClose, onOpen }: {
  items: Restaurant[]; hot: Map<string, HotInfo>; initialTab: "rules" | "sources"; initialQuery?: string;
  onClose: () => void; onOpen: (r: Restaurant) => void;
}) {
  const [tab, setTab] = useState(initialTab);
  const [q, setQ] = useState(initialQuery ?? "");
  const seedCount = items.filter((r) => r.created_by === "seed").length;
  const peerCount = items.length - seedCount;
  const list = useMemo(() => items
    .filter((r) => !q.trim() || [r.name, r.source, r.category, r.subcategory].join(" ").includes(q.trim()))
    .sort((a, b) => a.name.localeCompare(b.name, "ko")), [items, q]);

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal criteria" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="선정 기준과 출처">
        <button className="modal-x" onClick={onClose} aria-label="닫기">✕</button>
        <div className="modal-head">
          <span className="modal-icon">📋</span>
          <div><h2>선정 기준 · 출처</h2><p>어떤 가게를, 어떤 자료로 담았는지 알려드려요</p></div>
        </div>
        <div className="seg2">
          <button className={tab === "rules" ? "on" : ""} onClick={() => setTab("rules")}>선정 기준</button>
          <button className={tab === "sources" ? "on" : ""} onClick={() => setTab("sources")}>가게별 출처 ({items.length})</button>
        </div>

        {tab === "rules" ? (
          <div className="cr-body">
            <section>
              <h3>📍 대상 범위</h3>
              <p>하나금융그룹 청라 HQ 반경 <b>10km</b> 안의 음식점 · 카페 · 주점 (청라국제도시, 경서동, 정서진·아라뱃길, 검암, 루원시티).</p>
            </section>
            <section>
              <h3>🗂 어떻게 담았나요</h3>
              <ul>
                <li><b>초기 수록 {seedCount}곳</b> — 공개된 맛집 정보(다이닝코드, 식신, 테이블링, polle, 당근 등)와 블로그 후기, 카카오맵 청라동·경서동 길찾기 랭킹을 참고했어요. <b>주소를 확인할 수 있는 곳만</b> 넣고, ‘폐점’·‘오픈 예정’으로 표시된 곳은 제외했어요.</li>
                <li><b>동료 추천 {peerCount}곳</b> — 누구나 ‘맛집 추가’로 신청하고, 관리자가 확인·승인한 뒤 공개돼요.</li>
                <li>광고·협찬은 받지 않아요. 가게 순서(가이드 번호)는 구역과 HQ 거리 기준이에요.</li>
              </ul>
            </section>
            <section>
              <h3>🔍 정보별 출처</h3>
              <dl className="cr-dl">
                <dt>주소</dt><dd>공개 맛집 정보 · 카카오 장소 검색 · 카카오 우편번호 서비스</dd>
                <dt>지도 위치</dt><dd>카카오 장소 좌표 또는 OpenStreetMap. <b>점선 핀</b>은 같은 도로 기준 대략 위치예요.</dd>
                <dt>점심 차량</dt><dd>카카오내비 미래 운행 예측 — HQ 출발, 평일 11:30·12:15·13:00 평균</dd>
                <dt>🚌 셔틀</dt><dd>회사 운영 점심 셔틀 시간표. ‘도보 N분’은 가까운 정류장(남광하우스토리·청라1복지센터)에서 직선거리×1.3, 분당 70m로 계산해 <b>10분 이내</b>인 곳만 표시</dd>
                <dt>동료 평점</dt><dd>사내 동료들이 남긴 7점 만점 리뷰</dd>
                <dt>카카오 평점</dt><dd>관리자가 카카오맵에서 직접 확인해 입력 (확인 날짜 표시, 자동 수집 아님)</dd>
                <dt>👑 접대·VIP</dt><dd>룸·가격대·분위기 정보와 리뷰의 ‘접대/VIP’ 방문 목적을 참고</dd>
                <dt>사진</dt><dd>동료·관리자가 직접 올린 사진. 사진이 없으면 음식 종류별 <b>일러스트</b>(실제 사진 아님, Microsoft Fluent Emoji)</dd>
                <dt>영업시간·전화</dt><dd>공개 자료 기준이라 바뀌었을 수 있어요. 방문 전 확인해 주세요.</dd>
              </dl>
            </section>
            <section>
              <h3>🔥 HOT(지금 뜨는 곳) 기준</h3>
              <ul className="cr-hot">{HOT_RULES.map((t) => <li key={t}>{t}</li>)}</ul>
              <p className="hint">조회수는 개인을 알 수 없는 방식으로 집계하며 매일 바뀌어요. 지금 HOT: {hot.size ? [...hot.entries()].sort((a, b) => a[1].rank - b[1].rank).map(([id]) => items.find((r) => r.id === id)?.name).filter(Boolean).join(", ") : "아직 없음"}</p>
            </section>
            <section>
              <h3>🏆 카카오 랭킹 표시</h3>
              <p>카카오맵 ‘청라동·경서동 길찾기 랭킹’(2026년 11~12월)에 오른 가게예요.</p>
            </section>
          </div>
        ) : (
          <div className="cr-body">
            <input type="search" placeholder="가게 이름·출처 검색" value={q} onChange={(e) => setQ(e.target.value)} />
            <ul className="cr-list">
              {list.map((r) => (
                <li key={r.id}>
                  <button className="cr-name" onClick={() => onOpen(r)}>
                    <span>{catMeta(r.category).emoji}</span><b>{r.name}</b>
                    {hot.has(r.id) && <span className="hot-badge">🔥</span>}
                  </button>
                  <div className="cr-src">
                    {r.source
                      ? sourceLinks(r.name, r.source).map((l) => l.url
                        ? <a key={l.label} className="src-chip" href={l.url} target="_blank" rel="noreferrer">{l.label} ↗</a>
                        : <span key={l.label} className="src-chip">{l.label}</span>)
                      : <span className="src-chip peer">동료 추천{r.created_by && r.created_by !== "seed" ? ` · ${r.created_by}` : ""}</span>}
                  </div>
                  <div className="cr-meta">
                    {r.location_verified ? "위치 확인됨" : "대략 위치"}
                    {r.kakao_checked_at ? ` · 카카오 평점 ${r.kakao_checked_at.slice(2).replaceAll("-", ".")} 확인` : ""}
                  </div>
                </li>
              ))}
              {list.length === 0 && <li className="empty">검색 결과가 없어요</li>}
            </ul>
            <p className="hint">출처 버튼을 누르면 해당 사이트에서 가게 이름으로 검색한 결과가 열려요.</p>
          </div>
        )}
      </div>
    </div>
  );
}
