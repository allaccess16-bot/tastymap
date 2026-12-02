/** next/og 용 한글 폰트: 필요한 글자만 Google Fonts 에서 서브셋(ttf)으로 받아옴 */
export async function koreanFont(text: string, weight = 800) {
  const css = await (await fetch(`https://fonts.googleapis.com/css2?family=Noto+Sans+KR:wght@${weight}&text=${encodeURIComponent(text)}`)).text();
  const src = css.match(/src: url\((.+?)\) format\('(opentype|truetype)'\)/)?.[1];
  if (!src) throw new Error("font subset not found");
  return (await fetch(src)).arrayBuffer();
}
