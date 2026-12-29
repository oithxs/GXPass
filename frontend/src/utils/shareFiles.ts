// iPhone・iPad かどうか。iPad は Mac と名乗るので、タッチできるかどうかで見分ける
const isIos = (): boolean =>
  /iPhone|iPad|iPod/.test(navigator.userAgent) ||
  (navigator.userAgent.includes('Macintosh') && navigator.maxTouchPoints > 1);

// ファイルを共有メニューで保存するかどうか。
// iPhone・iPad でふつうにダウンロードすると、保存先が見つけにくく、2 枚続けると揃わないことがあるため。
// 共有メニューは https のページでしか使えないので、http では false になる。
export const shouldShareFiles = (type: string): boolean =>
  isIos() &&
  !!navigator.canShare &&
  navigator.canShare({ files: [new File(['test'], 'test', { type })] });

// データ URL や blob URL の中身を、共有メニューに渡せるファイルにする
export const urlToFile = async (url: string, fileName: string): Promise<File> => {
  const blob = await (await fetch(url)).blob();
  return new File([blob], fileName, { type: blob.type });
};

// ボタンを押してから時間がたち、共有メニューを開くのをブラウザに断られたか。
// Safari では、押してから約 5 秒を過ぎると断られる。もう一度押してもらえば開ける
export const isShareExpired = (err: unknown): boolean =>
  err instanceof DOMException && err.name === 'NotAllowedError';

// 共有メニューを開く。何も選ばずに閉じたときは、失敗ではないので何もしない
export const shareFiles = async (files: File[]): Promise<void> => {
  try {
    await navigator.share({ files });
  } catch (err: unknown) {
    if (err instanceof DOMException && err.name === 'AbortError') return;
    throw err;
  }
};
