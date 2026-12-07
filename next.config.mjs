/** @type {import('next').NextConfig} */

/**
 * 보안 헤더
 * - 강제 적용(CSP): 다른 사이트가 이 사이트를 iframe 으로 감싸는 것(클릭재킹), <base>·<object> 악용만 막음 → 기존 기능에 영향 없음
 * - 관찰 모드(CSP-Report-Only): 실제로 쓰는 외부 주소만 허용하는 전체 정책. 브라우저 콘솔 경고로만 나타나고 막지는 않음.
 *   운영에서 경고가 없는 것을 확인한 뒤 Content-Security-Policy 로 옮겨 강제 적용합니다 (docs/보안헤더.md).
 */
const enforced = ["frame-ancestors 'none'", "base-uri 'self'", "object-src 'none'", "form-action 'self'"].join("; ");

const reportOnly = [
  "default-src 'self'",
  // Next.js 인라인 스크립트, 카카오 우편번호 서비스
  "script-src 'self' 'unsafe-inline' https://t1.kakaocdn.net https://t1.daumcdn.net",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://cdn.jsdelivr.net",
  "font-src 'self' data: https://fonts.gstatic.com https://cdn.jsdelivr.net",
  // 지도 타일, Supabase Storage 사진, 업로드 미리보기(blob:)
  "img-src 'self' data: blob: https://*.supabase.co https://*.tile.openstreetmap.fr https://*.tile.openstreetmap.org",
  // Supabase API, 이동시간 즉석 추정(OSRM)
  "connect-src 'self' https://*.supabase.co https://router.project-osrm.org",
  // 카카오 우편번호 검색 창
  "frame-src https://*.daum.net https://*.kakao.com https://t1.kakaocdn.net",
  "worker-src 'self' blob:",
  "frame-ancestors 'none'", "base-uri 'self'", "object-src 'none'", "form-action 'self'",
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: enforced },
  { key: "Content-Security-Policy-Report-Only", value: reportOnly },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()" },
];

const nextConfig = {
  reactStrictMode: true,
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};
export default nextConfig;
