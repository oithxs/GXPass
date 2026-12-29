import { useCallback, useEffect, useRef, useState } from 'react';
import type { RefObject } from 'react';
import { toCanvas } from 'html-to-image';
import { fetchAsDataUrl } from '../utils/dataUrl';
import { downloadDataUrl } from '../utils/download';
import { createImagePdf } from '../utils/imagePdf';
import type { PdfPageImage } from '../utils/imagePdf';
import { isShareExpired, shareFiles, shouldShareFiles, urlToFile } from '../utils/shareFiles';
import type { BusinessCardData, CardSettings } from '../types/businessCard';

// exporting：PNG や PDF のファイルを作っている ／ printing：印刷画面を開こうとしている（この間はボタンと設定を無効にする）
// ready：ファイルはできたが、時間がかかって共有メニューを開けなかった（同じボタンをもう一度押すと、すぐに開く）
export type ExportStatus = 'idle' | 'exporting' | 'printing' | 'ready' | 'done' | 'error';

// 共有メニューを開けなかったときに残しておくファイル。
// 中身（data と settings）が変わったら使わないように、作ったときのものを一緒に持つ
interface PreparedFiles {
  kind: 'png' | 'pdf';
  files: File[];
  data: BusinessCardData;
  settings: CardSettings;
}

export interface UseCardExportResult {
  frontRef: RefObject<HTMLDivElement | null>;
  backRef: RefObject<HTMLDivElement | null>;
  exportPng: () => Promise<void>; // gxpass-{userName}-front.png と -back.png
  exportPdf: () => Promise<void>; // iPhone・iPad では gxpass-{userName}.pdf、それ以外では印刷画面
  status: ExportStatus;
  error: string | null;
}

// 名刺（344×208px）を 1075×650px（91×55mm を 300dpi）にする倍率
const PNG_PIXEL_RATIO = 1075 / 344;

// PDF に入れる画像は、印刷しても文字がきれいに見えるよう 600dpi にする
const PDF_PIXEL_RATIO = PNG_PIXEL_RATIO * 2;
const PDF_JPEG_QUALITY = 0.95;
const CARD_WIDTH_MM = 91;
const CARD_HEIGHT_MM = 55;

// 2 つ目のダウンロードを少し遅らせる（続けて始めると、ブラウザに止められることがあるため）
const SECOND_DOWNLOAD_DELAY_MS = 400;

// 「ダウンロードを開始しました」を出しておく時間
const DONE_MESSAGE_MS = 5000;

// 書き出しや印刷の前に、画像を待つ時間の上限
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
      img.src.startsWith('data:') ? img.src : fetchAsDataUrl(img.src, IMAGE_TIMEOUT_MS),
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

// 名刺の要素を画像（canvas）にする
const renderCanvas = async (
  node: HTMLElement,
  pixelRatio: number,
): Promise<HTMLCanvasElement> => {
  const options = { pixelRatio, includeStyleProperties: getExportStyleProperties() };
  const copy = await createExportCopy(node);
  try {
    // iOS Safari では、1 回目は画像やフォントが抜けることがあるので、2 回作って 2 回目を使う
    await toCanvas(copy, options);
    return await toCanvas(copy, options);
  } finally {
    copy.remove();
  }
};

const renderPng = async (node: HTMLElement): Promise<string> =>
  (await renderCanvas(node, PNG_PIXEL_RATIO)).toDataURL('image/png');

const renderPdfPage = async (node: HTMLElement): Promise<PdfPageImage> => {
  const canvas = await renderCanvas(node, PDF_PIXEL_RATIO);
  const jpeg = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('Error creating JPEG'))),
      'image/jpeg',
      PDF_JPEG_QUALITY,
    );
  });
  return { jpeg, width: canvas.width, height: canvas.height };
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

export const useCardExport = (
  data: BusinessCardData,
  settings: CardSettings,
): UseCardExportResult => {
  const { userName } = data;
  const frontRef = useRef<HTMLDivElement>(null);
  const backRef = useRef<HTMLDivElement>(null);
  const [status, setStatus] = useState<ExportStatus>('idle');
  const [error, setError] = useState<string | null>(null);
  const [prepared, setPrepared] = useState<PreparedFiles | null>(null);
  // 名刺の中身や設定が変わったら、残しておいたファイルは古いので使わない
  const usable = prepared?.data === data && prepared.settings === settings ? prepared : null;

  // 書き出しの途中でモーダルを閉じたり「QRのみ」に切り替えたりしたかを知るため
  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  // 作ったファイルを共有メニューに渡す。保存できたかはメニュー側で分かるので、メッセージは出さない
  const shareNew = useCallback(
    async (kind: PreparedFiles['kind'], files: File[]) => {
      try {
        await shareFiles(files);
        if (mountedRef.current) setStatus('idle');
      } catch (err: unknown) {
        if (!isShareExpired(err)) throw err;
        if (!mountedRef.current) return;
        // 作り直すとまた時間切れになるので、ファイルを残し、もう一度押してもらう
        setPrepared({ kind, files, data, settings });
        setStatus('ready');
      }
    },
    [data, settings],
  );

  // 残しておいたファイルを共有メニューに渡す。押してすぐなので、ここで断られたら時間切れではなく失敗とする
  const sharePrepared = useCallback(async (files: File[]) => {
    setPrepared(null);
    setStatus('exporting');
    setError(null);
    try {
      await shareFiles(files);
      if (mountedRef.current) setStatus('idle');
    } catch (err: unknown) {
      if (!mountedRef.current) return;
      setError(err instanceof Error ? err.message : String(err));
      setStatus('error');
    }
  }, []);

  const exportPng = useCallback(async () => {
    if (usable?.kind === 'png') return sharePrepared(usable.files);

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

      const frontName = `gxpass-${userName}-front.png`;
      const backName = `gxpass-${userName}-back.png`;

      // iPhone・iPad では共有メニューを開く
      if (shouldShareFiles('image/png')) {
        await shareNew('png', [
          await urlToFile(frontPng, frontName),
          await urlToFile(backPng, backName),
        ]);
        return;
      }

      downloadDataUrl(frontPng, frontName);
      await wait(SECOND_DOWNLOAD_DELAY_MS);
      // 1 枚目を保存した後に閉じても、2 枚目（もう作ってある）は保存して揃える
      downloadDataUrl(backPng, backName);
      if (mountedRef.current) setStatus('done');
    } catch (err: unknown) {
      if (!mountedRef.current) return;
      setError(err instanceof Error ? err.message : String(err));
      setStatus('error');
    }
  }, [userName, usable, sharePrepared, shareNew]);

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

  // iPhone・iPad では、印刷画面からの保存が分かりにくく、用紙も A4 になってしまうので、
  // 名刺サイズの PDF を作って共有メニューに渡す。それ以外では印刷画面を開く
  const exportPdf = useCallback(async () => {
    if (!shouldShareFiles('application/pdf')) return printPdf();
    if (usable?.kind === 'pdf') return sharePrepared(usable.files);

    const front = frontRef.current;
    const back = backRef.current;
    if (!front || !back) return;
    const isAlive = () => mountedRef.current && front.isConnected && back.isConnected;

    setStatus('exporting');
    setError(null);
    try {
      await document.fonts.ready;
      if (!isAlive()) return;
      const frontPage = await renderPdfPage(front);
      if (!isAlive()) return;
      const backPage = await renderPdfPage(back);
      if (!isAlive()) return;

      const pdf = createImagePdf([frontPage, backPage], CARD_WIDTH_MM, CARD_HEIGHT_MM);
      await shareNew('pdf', [new File([pdf], `gxpass-${userName}.pdf`, { type: pdf.type })]);
    } catch (err: unknown) {
      if (!mountedRef.current) return;
      setError(err instanceof Error ? err.message : String(err));
      setStatus('error');
    }
  }, [userName, usable, sharePrepared, shareNew, printPdf]);

  // 名刺のタブを閉じたら、ほかのページをふつうに印刷できるように戻す
  useEffect(() => () => document.body.classList.remove('bc-printing'), []);

  return {
    frontRef,
    backRef,
    exportPng,
    exportPdf,
    // 残しておいたファイルが古くなったら、「もう一度押すと保存できます」も消す
    status: status === 'ready' && !usable ? 'idle' : status,
    error,
  };
};
