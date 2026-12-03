"use client";
import { useEffect, useMemo, useState } from "react";
import QRCode from "qrcode";
import { copyText, shareMessage, shareUrl, type ShareTarget } from "@/lib/share";
import { catMeta } from "@/lib/config";
import { track } from "@/lib/track";

type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };

export default function ShareModal({ target, onClose, installPrompt }: {
  target: ShareTarget; onClose: () => void; installPrompt: InstallEvent | null;
}) {
  const link = useMemo(() => shareUrl(target, "share"), [target]);
  const qrLink = useMemo(() => shareUrl(target, "qr"), [target]);
  const [msg, setMsg] = useState(() => shareMessage(target));
  const [qr, setQr] = useState("");
  const [done, setDone] = useState<string | null>(null);
  const [canShare, setCanShare] = useState(false);
  const [isIOS, setIsIOS] = useState(false);
  const [standalone, setStandalone] = useState(false);

  useEffect(() => { track("share", target.kind === "place" ? target.r.id : undefined); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    QRCode.toDataURL(qrLink, { width: 640, margin: 2, errorCorrectionLevel: "M", color: { dark: "#26211d", light: "#ffffff" } }).then(setQr);
    setCanShare(typeof navigator !== "undefined" && !!navigator.share);
    setIsIOS(/iPhone|iPad|iPod/.test(navigator.userAgent));
    setStandalone(window.matchMedia("(display-mode: standalone)").matches);
  }, [qrLink]);

  const flash = (k: string) => { setDone(k); setTimeout(() => setDone(null), 1600); };
  const full = `${msg}\n${link}`;
  const native = async () => {
    try { await navigator.share({ title: target.kind === "app" ? "청라 맛집 가이드맵" : target.r.name, text: msg, url: link }); } catch {}
  };
  const saveQr = () => {
    const a = document.createElement("a");
    a.href = qr;
    a.download = target.kind === "app" ? "청라맛집가이드맵-QR.png" : `${target.r.name}-QR.png`;
    a.click();
  };

  const title = target.kind === "app" ? "친구에게 앱 추천하기" : `${target.r.name} 공유`;
  const icon = target.kind === "app" ? "📣" : catMeta(target.r.category).emoji;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal share" onClick={(e) => e.stopPropagation()} role="dialog" aria-label={title}>
        <button className="modal-x" onClick={onClose} aria-label="닫기">✕</button>
        <div className="modal-head">
          <span className="modal-icon">{icon}</span>
          <div><h2>{title}</h2><p>{target.kind === "app" ? "동료가 많아질수록 리뷰가 쌓여 더 정확해져요" : "링크를 받으면 지도와 상세 정보가 바로 열려요"}</p></div>
        </div>

        <div className="share-main">
          {canShare && (
            <button className="btn primary wide share-big" onClick={native}>
              <span>💬</span> 카카오톡·문자 등으로 보내기
            </button>
          )}
          <div className="share-grid">
            <button className="btn" onClick={async () => (await copyText(full)) && flash("full")}>{done === "full" ? "✓ 복사됨" : "메시지+링크 복사"}</button>
            <button className="btn" onClick={async () => (await copyText(link)) && flash("link")}>{done === "link" ? "✓ 복사됨" : "링크만 복사"}</button>
            <a className="btn" href={`sms:?&body=${encodeURIComponent(full)}`}>문자</a>
            <a className="btn" href={`mailto:?subject=${encodeURIComponent(title)}&body=${encodeURIComponent(full)}`}>메일</a>
          </div>
          {!canShare && <p className="hint">PC에서는 ‘메시지+링크 복사’ 후 카카오톡·메신저에 붙여넣으세요. 링크에 미리보기 카드가 붙어요.</p>}
          <label className="share-msg">
            <span>보낼 메시지 <span className="muted">(수정 가능)</span></span>
            <textarea rows={target.kind === "app" ? 4 : 5} value={msg} onChange={(e) => setMsg(e.target.value)} />
          </label>
        </div>

        <section className="share-qr">
          <div className="qr-box">{qr ? <img src={qr} alt="QR 코드" /> : <div className="qr-ph" />}</div>
          <div className="qr-side">
            <h3>QR 코드</h3>
            <p className="hint">화면을 보여주거나 저장해서 단톡방·게시판·엘리베이터 공지에 붙여보세요. 휴대폰 카메라로 찍으면 바로 열려요.</p>
            <div className="qr-actions">
              <button className="btn sm" onClick={saveQr} disabled={!qr}>QR 이미지 저장</button>
              {target.kind === "app"
                ? <a className="btn sm" href="/poster" target="_blank" rel="noreferrer">A4 포스터 인쇄</a>
                : <a className="btn sm" href={`/poster?r=${encodeURIComponent(target.r.id)}`} target="_blank" rel="noreferrer">가게 포스터</a>}
            </div>
          </div>
        </section>

        {!standalone && (
          <section className="share-install">
            <span className="share-install-icon"><img src="/icon-192.png" alt="" /></span>
            <div>
              <b>홈 화면에 추가하면 앱처럼 써요</b>
              <p className="hint">
                {installPrompt ? "아래 버튼으로 바로 설치할 수 있어요."
                  : isIOS ? "Safari 하단 공유 버튼 → ‘홈 화면에 추가’를 누르세요."
                  : "브라우저 메뉴(⋮) → ‘홈 화면에 추가’ 또는 ‘앱 설치’를 누르세요."}
              </p>
            </div>
            {installPrompt && <button className="btn sm primary" onClick={() => installPrompt.prompt()}>설치</button>}
          </section>
        )}
      </div>
    </div>
  );
}
