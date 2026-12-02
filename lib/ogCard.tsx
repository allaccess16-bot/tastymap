import { HANA_LOGO_DATA_URI } from "./hanaLogoData";

export const OG_SIZE = { width: 1200, height: 630 };

export const hanaLogo = () => HANA_LOGO_DATA_URI;

const C = { ink: "#26211d", muted: "#8a8079", brand: "#009178", paper: "#f7f4ef", accent: "#f2643f", sun: "#ffcb52" };

export function Frame({ children, footer }: { children: React.ReactNode; footer: string }) {
  return (
    <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", background: C.paper, padding: "56px 64px", fontFamily: "KR", color: C.ink }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <img src={hanaLogo()} height={40} style={{ height: 40 }} />
        <div style={{ display: "flex", fontSize: 26, color: C.brand, background: "#e3f3ee", padding: "8px 20px", borderRadius: 999 }}>청라 맛집 가이드맵</div>
      </div>
      <div style={{ display: "flex", flexDirection: "column", flex: 1, justifyContent: "center" }}>{children}</div>
      <div style={{ display: "flex", fontSize: 24, color: C.muted }}>{footer}</div>
    </div>
  );
}
export const OG_COLORS = C;
