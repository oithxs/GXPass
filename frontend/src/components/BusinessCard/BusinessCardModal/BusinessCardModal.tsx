import { useEffect, useMemo, useRef, useState } from 'react';
import './BusinessCardModal.css';
import type { CardResponse } from '../../../types/card';
import type { BusinessCardTab, QrState } from '../../../types/businessCard';
import { useQr } from '../../../hooks/qr';
import { useCardSettings } from '../../../hooks/cardSettings';
import { getAvailability, toBusinessCardData } from '../../../utils/businessCardData';
import SegmentedControl from '../../SegmentedControl/SegmentedControl';
import CardTab from '../CardTab/CardTab';
import QrTab from '../QrTab/QrTab';

interface BusinessCardModalProps {
  // Card.tsx が持っているカード情報を受け取り、もう一度 fetch しない
  cardResponse: CardResponse;
  onClose: () => void;
}

const TAB_OPTIONS = [
  { value: 'card', label: '名刺' },
  { value: 'qr', label: 'QRのみ' },
] as const satisfies readonly { value: BusinessCardTab; label: string }[];

// 「名刺・QR」ボタンで開く画面。PC ではポップアップ、スマホ（600px 以下）では全画面
const BusinessCardModal = ({ cardResponse, onClose }: BusinessCardModalProps) => {
  const [tab, setTab] = useState<BusinessCardTab>('card');
  const cardSettings = useCardSettings();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  // 背景で押し始めたか（ダイアログの中から外へドラッグしたときに閉じないようにする）
  const pressedOnBackdropRef = useRef(false);

  const userName = cardResponse.user_info.user_name;
  const { qrData, error: qrError } = useQr(userName);

  // useQr の結果を「読み込み中・取得済み・失敗」のどれかにまとめる
  const qrImageUrl = qrData?.qr_image_url ?? null;
  const qr = useMemo<QrState>(() => {
    if (qrImageUrl) return { status: 'ready', imageUrl: qrImageUrl };
    if (qrError) return { status: 'error' };
    return { status: 'loading' };
  }, [qrImageUrl, qrError]);

  const data = useMemo(
    () => toBusinessCardData(cardResponse, qr, window.location.origin),
    [cardResponse, qr],
  );
  const availability = useMemo(() => getAvailability(data), [data]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    // 閉じたときに、開く前のボタン（「名刺・QR」）へフォーカスを戻すため
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;

    // showModal で開くと、ブラウザが次のことをしてくれる
    // - Tab キーのフォーカスをダイアログの中に閉じ込める
    // - 後ろのページを操作できないようにする（inert）
    // - Esc キーで cancel イベントを出す
    // （開発中の StrictMode では 2 回呼ばれるので、開いていないときだけ開く）
    if (!dialog.open) dialog.showModal();
    // 開いたら閉じるボタンにフォーカスを移し、キーボードでもすぐ操作できるようにする
    closeButtonRef.current?.focus();

    // 開いている間は、後ろのページがスクロールしないようにする
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    return () => {
      document.body.style.overflow = previousOverflow;
      previousFocus?.focus();
    };
  }, []);

  return (
    <dialog
      ref={dialogRef}
      className="bc-modal-overlay"
      aria-labelledby="bc-modal-title"
      // Esc キー：ブラウザに閉じさせず、親（Card.tsx）に閉じてもらう
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      // ブラウザが自分で閉じた場合（Esc を続けて押したときなど）も、親の状態を合わせる
      onClose={onClose}
      // 背景（ダイアログの余白）で押して、背景で離したときだけ閉じる
      onPointerDown={(e) => {
        pressedOnBackdropRef.current = e.target === e.currentTarget;
      }}
      onClick={(e) => {
        if (pressedOnBackdropRef.current && e.target === e.currentTarget) onClose();
        pressedOnBackdropRef.current = false;
      }}
    >
      <div className="bc-modal">
        <header className="bc-modal-header">
          <h1 id="bc-modal-title" className="bc-modal-title">
            名刺を作成
          </h1>
          <div className="bc-modal-tabs">
            <SegmentedControl
              ariaLabel="表示するもの"
              options={TAB_OPTIONS}
              value={tab}
              onChange={setTab}
            />
          </div>
          <button
            ref={closeButtonRef}
            type="button"
            className="bc-modal-close"
            aria-label="閉じる"
            onClick={onClose}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </header>

        {tab === 'card' ? (
          <CardTab data={data} availability={availability} cardSettings={cardSettings} />
        ) : (
          <QrTab userName={userName} cardUrl={data.cardUrl} qr={qr} />
        )}
      </div>
    </dialog>
  );
};

export default BusinessCardModal;
