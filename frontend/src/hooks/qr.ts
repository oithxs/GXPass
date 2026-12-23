import { useEffect, useState } from 'react';
import type { QrResponse } from '../types/qr';

// 取得が終わった結果。だれの QR かを一緒に持ち、別のユーザーの結果を使わないようにする
interface QrResult {
  userName: string;
  qrData: QrResponse | null;
  error: string | null;
}

export const useQr = (user_name: string) => {
  const [result, setResult] = useState<QrResult | null>(null);

  useEffect(() => {
    // 画面を閉じた後や user_name が変わった後に届いた結果は使わない
    let cancelled = false;
    let objectUrl: string | null = null;

    const fetchQrData = async () => {
      try {
        const response = await fetch(`/api/v1/cards/${user_name}/qr`);
        if (!response.ok) {
          throw new Error(`Error fetching QR data: ${response.statusText}`);
        }
        const blob = await response.blob();
        if (cancelled) return;
        objectUrl = URL.createObjectURL(blob);
        setResult({ userName: user_name, qrData: { qr_image_url: objectUrl }, error: null });
      } catch (err: unknown) {
        if (cancelled) return;
        setResult({ userName: user_name, qrData: null, error: (err as Error).message });
      }
    };
    fetchQrData();

    return () => {
      cancelled = true;
      // 作った blob URL を解放して、メモリに画像が残り続けないようにする
      if (objectUrl) URL.revokeObjectURL(objectUrl);
      // 解放した URL や前のエラーが残らないよう、「読み込み中」に戻す
      setResult(null);
    };
  }, [user_name]);

  // user_name が変わった直後は、まだ前のユーザーの結果が入っているので使わない
  const current = result?.userName === user_name ? result : null;

  return {
    qrData: current?.qrData ?? null,
    loading: current === null,
    error: current?.error ?? null,
  };
};
