import { useCallback, useEffect, useRef, useState } from 'react';
import type { RefObject } from 'react';
import { toPng } from 'html-to-image';
import { fetchAsDataUrl } from '../utils/dataUrl';
import { downloadDataUrl } from '../utils/download';

// exporting：PNG を作っている ／ printing：印刷画面を開こうとしている（この間はボタンと設定を無効にする）
export type ExportStatus = 'idle' | 'exporting' | 'printing' | 'done' | 'error';

export interface UseCardExportResult {
  frontRef: RefObject<HTMLDivElement | null>;
  backRef: RefObject<HTMLDivElement | null>;
  exportPng: () => Promise<void>; // gxpass-{userName}-front.png と -back.png
  printPdf: () => Promise<void>;
  status: ExportStatus;
  error: string | null;
}

// 名刺（344×208px）を 1075×650px（91×55mm を 300dpi）にする倍率
const PNG_PIXEL_RATIO = 1075 / 344;

// 2 つ目のダウンロードを少し遅らせる（続けて始めると、ブラウザに止められることがあるため）
const SECOND_DOWNLOAD_DELAY_MS = 400;

// 「ダウンロードを開始しました」を出しておく時間
const DONE_MESSAGE_MS = 5000;

// 印刷の前に画像を待つ時間の上限
const IMAGE_TIMEOUT_MS = 10000;

// 読み込みに失敗した画像が、代わりの画像に変わるのを待つ時間
const IMAGE_RETRY_DELAY_MS = 50;

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

// html-to-image に写させる CSS プロパティの一覧。
// Safari（WebKit）は角丸を corner という短縮形で書き出すが、それを自分で読み戻せず、角丸が消えてしまう。
// corner- で始まるものを除くと border-radius として写されるので、角丸が残る。
const getExportStyleProperties = (): string[] =>
  Array.from(window.getComputedStyle(document.documentElement)).filter(
    (name) => !name.startsWith('corner-'),
  );

// 名刺の複製を作り、中の画像（アバターと QR）をデータ URL に差し替える。使い終わったら remove() で消す。
// - html-to-image に取得を任せると、一度失敗した画像を「失敗」のまま覚えてしまい、
//   ページを再読み込みするまで保存できなくなるため、先に自分で取得しておく。
// - 元の名刺の src を書き換えると、戻すときに画像の読み込み直しが起き、失敗することがあるため、複製を使う。
const createExportCopy = async (node: HTMLElement): Promise<HTMLElement> => {
  const dataUrls = await Promise.all(
    Array.from(node.querySelectorAll('img')).map((img) =>
      img.src.startsWith('data:') ? img.src : fetchAsDataUrl(img.src),
    ),
  );
  const copy = node.cloneNode(true) as HTMLElement;
  copy.querySelectorAll('img').forEach((img, i) => {
    img.src = dataUrls[i];
  });
  // 同じ CSS が効くよう、元の名刺の隣（画面の外）に置く
  node.after(copy);
  return copy;
};

// 名刺の要素を PNG のデータ URL にする
const renderPng = async (node: HTMLElement): Promise<string> => {
  const options = {
    pixelRatio: PNG_PIXEL_RATIO,
    includeStyleProperties: getExportStyleProperties(),
  };
  const copy = await createExportCopy(node);
  try {
    // iOS Safari では、1 回目は画像やフォントが抜けることがあるので、2 回作って 2 回目を使う
    await toPng(copy, options);
    return await toPng(copy, options);
  } finally {
    copy.remove();
  }
};

// 名刺の中の画像が、すべて表示できる状態になるまで待つ
const waitForImages = async (nodes: HTMLElement[]): Promise<void> => {
  const loadAll = async () => {
    // アバターの読み込みに失敗すると代わりの画像に変わるので、そのときはもう一度だけ待つ
    for (let attempt = 0; attempt < 2; attempt++) {
      const images = nodes.flatMap((node) => Array.from(node.querySelectorAll('img')));
      const results = await Promise.allSettled(images.map((img) => img.decode()));
      if (results.every((result) => result.status === 'fulfilled')) return;
      await wait(IMAGE_RETRY_DELAY_MS);
    }
    throw new Error('Error loading card images');
  };
  // 画像がいつまでも届かないときに、ボタンが押せないままにならないようにする
  const timeout = wait(IMAGE_TIMEOUT_MS).then(() => {
    throw new Error('Timed out loading card images');
  });
  await Promise.race([loadAll(), timeout]);
};

export const useCardExport = (userName: string): UseCardExportResult => {
  const frontRef = useRef<HTMLDivElement>(null);
  const backRef = useRef<HTMLDivElement>(null);
  const [status, setStatus] = useState<ExportStatus>('idle');
  const [error, setError] = useState<string | null>(null);

  // 書き出しの途中でモーダルを閉じたり「QRのみ」に切り替えたりしたかを知るため
  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const exportPng = useCallback(async () => {
    const front = frontRef.current;
    const back = backRef.current;
    if (!front || !back) return;

    // 途中で閉じられたら、それ以上は何もしない。
    // 画面から外れた要素や、解放済みの QR 画像から作ると、崩れた PNG が保存されてしまうため
    const isAlive = () => mountedRef.current && front.isConnected && back.isConnected;

    setStatus('exporting');
    setError(null);
    try {
      // フォントの読み込みが終わる前に書き出すと、別のフォントで画像になってしまう
      await document.fonts.ready;
      if (!isAlive()) return;
      const frontPng = await renderPng(front);
      if (!isAlive()) return;
      const backPng = await renderPng(back);
      if (!isAlive()) return;

      downloadDataUrl(frontPng, `gxpass-${userName}-front.png`);
      await wait(SECOND_DOWNLOAD_DELAY_MS);
      // 1 枚目を保存した後に閉じても、2 枚目（もう作ってある）は保存して揃える
      downloadDataUrl(backPng, `gxpass-${userName}-back.png`);
      if (mountedRef.current) setStatus('done');
    } catch (err: unknown) {
      if (!mountedRef.current) return;
      setError(err instanceof Error ? err.message : String(err));
      setStatus('error');
    }
  }, [userName]);

  // 「ダウンロードを開始しました」は、しばらくしたら消す（設定を変えた後まで残らないように）
  useEffect(() => {
    if (status !== 'done') return;
    const timer = setTimeout(() => setStatus('idle'), DONE_MESSAGE_MS);
    return () => clearTimeout(timer);
  }, [status]);

  const printPdf = useCallback(async () => {
    const front = frontRef.current;
    const back = backRef.current;
    if (!front || !back) return;

    // フォントや画像を待っている間に続けて押され、印刷画面が 2 回開くのを防ぐ
    setStatus('printing');
    setError(null);
    try {
      await document.fonts.ready;
      // 画像の読み込みが終わる前に印刷すると、アバターが抜けてしまう
      await waitForImages([front, back]);
      // 待っている間に閉じられたら、印刷する名刺がもうないので何もしない
      if (!mountedRef.current) return;
      // CardExportSheet.css の印刷用スタイルは、body に bc-printing が付いているときだけ効く。
      // 印刷の後も付けたままにし、名刺のタブを閉じるときに外す（下の useEffect）。
      // iOS Safari では、印刷する内容が作られる前に afterprint が届くことがあり、
      // そこで外すと、名刺ではなくページ全体が印刷されるおそれがあるため
      document.body.classList.add('bc-printing');
      window.print();
      setStatus('idle');
    } catch (err: unknown) {
      document.body.classList.remove('bc-printing');
      if (!mountedRef.current) return;
      setError(err instanceof Error ? err.message : String(err));
      setStatus('error');
    }
  }, []);

  // 名刺のタブを閉じたら、ほかのページをふつうに印刷できるように戻す
  useEffect(() => () => document.body.classList.remove('bc-printing'), []);

  return { frontRef, backRef, exportPng, printPdf, status, error };
};
