"use client";
import { useState } from "react";
import { adminChangePassword, adminLogin, adminLogout, adminRecomputeDrive, type DriveResult } from "@/lib/data";

export default function AdminModal({ isAdmin, onClose, onChange, onReload, onKakao, onMenus, onPending, onStats, pendingCount = 0 }: {
  isAdmin: boolean; onClose: () => void; onChange: (v: boolean) => void; onReload: () => void; onKakao: () => void; onMenus: () => void;
  onPending: () => void; onStats: () => void; pendingCount?: number;
}) {
  const [pass, setPass] = useState("");
  const [cur, setCur] = useState("");
  const [next, setNext] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const [progress, setProgress] = useState("");
  const [driveFailed, setDriveFailed] = useState<DriveResult["failed"]>([]);
  const recompute = async (mode: "missing" | "all" | "ids", ids?: string[]) => {
    setProgress("");
    const r = await adminRecomputeDrive(mode, { ids, onProgress: (d, t) => setProgress(`계산 중… ${d}/${t}`) });
    setDriveFailed(r.failed); onReload();
    const src = [r.kakao && `카카오 예측 ${r.kakao}곳`, r.estimate && `도로 경로 추정 ${r.estimate}곳`].filter(Boolean).join(", ");
    return `${r.updated}곳 계산 완료${src ? ` (${src})` : ""}${r.failed.length ? ` · 실패 ${r.failed.length}곳: ${r.failed.map((f) => f.name).join(", ")}` : ""}`;
  };

  const run = async (key: string, fn: () => Promise<string>) => {
    setBusy(key); setMsg(null);
    try { setMsg({ ok: true, text: await fn() }); } catch (e: any) { setMsg({ ok: false, text: e.message }); } finally { setBusy(null); }
  };

  const login = (e: React.FormEvent) => {
    e.preventDefault();
    run("login", async () => {
      const ok = await adminLogin(pass);
      if (!ok) throw new Error("비밀번호가 올바르지 않습니다");
      onChange(true); setPass("");
      return "관리자 모드가 켜졌어요. 리뷰·가게 정보 옆에 관리 버튼이 표시됩니다.";
    });
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal admin" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="관리자">
        <button className="modal-x" onClick={onClose} aria-label="닫기">✕</button>
        <div className="modal-head">
          <span className="modal-icon">🔐</span>
          <div><h2>관리자</h2><p>리뷰·가게 정보 수정 및 삭제 권한</p></div>
        </div>

        {!isAdmin ? (
          <form className="stack" onSubmit={login}>
            <input type="password" autoFocus autoComplete="current-password" placeholder="관리자 비밀번호" value={pass} onChange={(e) => setPass(e.target.value)} />
            <button className="btn primary" disabled={!pass || !!busy}>{busy ? "확인 중…" : "로그인"}</button>
            <p className="hint">10분 안에 10번 틀리면 잠시 잠깁니다.</p>
          </form>
        ) : (
          <div className="stack">
            <div className="admin-on">✅ 관리자 모드 사용 중 <span className="hint">(탭을 닫거나 12시간이 지나면 자동 로그아웃)</span></div>

            <section className="admin-tool">
              <h3>📊 방문 통계</h3>
              <p className="hint">지금 접속자, 오늘·누적 방문자와 조회수, 인기 가게, 유입 경로를 봐요.</p>
              <div className="row"><button className="btn primary" onClick={onStats}>통계 보기</button></div>
            </section>

            <section className={`admin-tool${pendingCount ? " attention" : ""}`}>
              <h3>🆕 등록 신청 승인 {pendingCount > 0 && <span className="count-badge">{pendingCount}</span>}</h3>
              <p className="hint">{pendingCount ? `승인을 기다리는 신청이 ${pendingCount}건 있어요.` : "대기 중인 신청이 없어요."} 관리자 로그인 상태에서 추가한 가게는 바로 공개돼요.</p>
              <div className="row"><button className="btn primary" onClick={onPending}>승인 화면 열기</button></div>
            </section>

            <section className="admin-tool">
              <h3>⭐ 카카오맵 평점 일괄 입력</h3>
              <p className="hint">가게별로 카카오맵을 열어 현재 평점·리뷰 수를 확인하고 한 화면에서 옮겨 적어요.</p>
              <div className="row"><button className="btn primary" onClick={onKakao}>입력 화면 열기</button></div>
            </section>

            <section className="admin-tool">
              <h3>📖 메뉴판 점검</h3>
              <p className="hint">메뉴판이 없거나 적은 가게를 모아 보고, 카카오맵 메뉴를 복사해 바로 붙여넣어 등록해요.</p>
              <div className="row"><button className="btn primary" onClick={onMenus}>점검 화면 열기</button></div>
            </section>

            <section className="admin-tool">
              <h3>🚗 점심시간 차량 이동시간 다시 계산</h3>
              <p className="hint">Vercel 환경변수 <code>KAKAO_REST_KEY</code>가 있으면 카카오내비 예측(평일 11:30·12:15·13:00 출발 평균), 없으면 도로 경로 기반 추정치로 계산합니다.</p>
              <div className="row">
                <button className="btn" disabled={!!busy} onClick={() => run("missing", () => recompute("missing"))}>{busy === "missing" ? progress || "계산 중…" : "빈 항목만"}</button>
                <button className="btn" disabled={!!busy} onClick={() => run("all", () => recompute("all"))}>{busy === "all" ? progress || "계산 중…" : "전체 다시 계산"}</button>
                {driveFailed.length > 0 && (
                  <button className="btn" disabled={!!busy} onClick={() => run("retry", () => recompute("ids", driveFailed.map((f) => f.id)))}>
                    {busy === "retry" ? progress || "계산 중…" : `실패한 ${driveFailed.length}곳만 다시`}
                  </button>
                )}
              </div>
            </section>

            <section className="admin-tool">
              <h3>🔑 관리자 비밀번호 변경</h3>
              <div className="row">
                <input type="password" autoComplete="current-password" placeholder="현재 비밀번호" value={cur} onChange={(e) => setCur(e.target.value)} />
                <input type="password" autoComplete="new-password" placeholder="새 비밀번호 (10자 이상)" value={next} onChange={(e) => setNext(e.target.value)} />
                <button className="btn" disabled={!cur || next.length < 10 || !!busy} onClick={() => run("pw", async () => {
                  await adminChangePassword(cur, next); setCur(""); setNext(""); return "비밀번호를 변경했어요. 다른 기기의 관리자 로그인은 모두 해제됐어요.";
                })}>변경</button>
              </div>
            </section>

            <button className="btn ghost" onClick={() => { void adminLogout(); onChange(false); setMsg(null); }}>로그아웃</button>
          </div>
        )}
        {msg && <p className={msg.ok ? "ok" : "err"}>{msg.text}</p>}
      </div>
    </div>
  );
}
