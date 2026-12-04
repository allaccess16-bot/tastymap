import type { NewMenuItem } from "./data";

/** "김치찌개 9,000원", "삼겹살(1인분) - 16000", "모둠회 시가", "아메리카노 4.5" → {name, price, note} */
export function parseMenuLines(text: string): NewMenuItem[] {
  const out: NewMenuItem[] = [];
  for (const raw of text.split(/\r?\n/)) {
    let line = raw.replace(/[•·▪︎\-–—*]+\s*$/, "").trim();
    if (!line) continue;
    let sig = false;
    if (/^[★⭐*]/.test(line) || /\(대표\)|\[대표\]|대표\s*$/.test(line)) { sig = true; line = line.replace(/^[★⭐*]\s*/, "").replace(/\(대표\)|\[대표\]|대표\s*$/, "").trim(); }
    let price: number | null = null; let note: string | undefined;
    const m = line.match(/^(.*?)[\s.:\-–—…·]*(\d{1,3}(?:[,，]\d{3})+|\d+(?:\.\d+)?)\s*(만\s*원|천\s*원|원|₩|won|k)?\s*$/i);
    if (m && m[1].trim()) {
      let n = parseFloat(m[2].replace(/[,，]/g, ""));
      const unit = (m[3] ?? "").replace(/\s/g, "").toLowerCase();
      if (unit === "만원") n *= 10000;
      else if (unit === "천원" || unit === "k") n *= 1000;
      else if (n < 100 && /\./.test(m[2])) n *= 1000;          // 4.5 → 4,500 (카페식 표기)
      else if (n < 100 && !unit) n *= 1000;                     // 9 → 9,000
      price = Math.round(n);
      line = m[1].trim();
    } else if (/\s(시가|변동)$/.test(line)) {
      note = "시가"; line = line.replace(/\s(시가|변동)$/, "").trim();
    }
    line = line.replace(/[\s.:\-–—…·]+$/, "");
    if (!line) continue;
    out.push({ name: line.slice(0, 40), price, note, sig });
  }
  return out.slice(0, 40);
}

export const won = (n: number) => `${n.toLocaleString("ko-KR")}원`;
