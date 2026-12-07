import next from "eslint-config-next/core-web-vitals";
import ts from "eslint-config-next/typescript";

const config = [
  ...next,
  ...ts,
  { ignores: [".next/**", "node_modules/**", "output/**", "backups/**", "public/**", "next-env.d.ts"] },
  {
    rules: {
      // 기존 코드에 any 가 많아 경고로만 표시 (점진적으로 줄이기)
      "@typescript-eslint/no-explicit-any": "warn",
      "@next/next/no-img-element": "off", // 사용자 업로드 사진·일러스트는 next/image 최적화 대상이 아님
      // React 19 / React Compiler 대비 새 규칙 — 현재 동작에는 문제가 없으나 구조 변경이 필요해 경고로 두고 단계적으로 정리 (docs 기술부채 참고)
      "react-hooks/set-state-in-effect": "warn",
      "react-hooks/refs": "warn",
      "react-hooks/purity": "warn",
    },
  },
];
export default config;
