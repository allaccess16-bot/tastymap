"use client";

/** 이미지를 브라우저에서 줄여 JPEG Blob 으로 (EXIF 회전 반영) */
async function resize(file: File, max: number, quality: number): Promise<Blob> {
  const bmp = await createImageBitmap(file, { imageOrientation: "from-image" } as ImageBitmapOptions);
  const scale = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const w = Math.round(bmp.width * scale), h = Math.round(bmp.height * scale);
  const canvas = document.createElement("canvas");
  canvas.width = w; canvas.height = h;
  canvas.getContext("2d")!.drawImage(bmp, 0, 0, w, h);
  bmp.close?.();
  return new Promise((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error("이미지 변환 실패"))), "image/jpeg", quality));
}

/** 정사각 썸네일 (가운데 크롭) */
async function squareThumb(file: File, size: number): Promise<Blob> {
  const bmp = await createImageBitmap(file, { imageOrientation: "from-image" } as ImageBitmapOptions);
  const s = Math.min(bmp.width, bmp.height);
  const canvas = document.createElement("canvas");
  canvas.width = size; canvas.height = size;
  canvas.getContext("2d")!.drawImage(bmp, (bmp.width - s) / 2, (bmp.height - s) / 2, s, s, 0, 0, size, size);
  bmp.close?.();
  return new Promise((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error("이미지 변환 실패"))), "image/jpeg", 0.82));
}

export async function preparePhoto(file: File) {
  if (!file.type.startsWith("image/")) throw new Error("이미지 파일만 올릴 수 있어요");
  if (file.size > 25 * 1024 * 1024) throw new Error("25MB 이하 사진만 올릴 수 있어요");
  const [full, thumb] = await Promise.all([resize(file, 1400, 0.82), squareThumb(file, 240)]);
  if (full.size > 3 * 1024 * 1024) throw new Error("사진이 너무 커요. 다른 사진을 골라주세요");
  return { full, thumb };
}
