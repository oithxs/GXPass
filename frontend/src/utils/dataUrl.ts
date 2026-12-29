// 画像などを取得して、データ URL（data:image/png;base64,...）にする。
// 取得できないときや、timeoutMs までに受け取り終わらないときは例外を投げる
export const fetchAsDataUrl = async (url: string, timeoutMs: number): Promise<string> => {
  const response = await fetch(url, { signal: AbortSignal.timeout(timeoutMs) });
  if (!response.ok) {
    throw new Error(`Error fetching image: ${response.status} ${response.statusText}`);
  }
  const blob = await response.blob();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error ?? new Error('Error reading image'));
    reader.readAsDataURL(blob);
  });
};
