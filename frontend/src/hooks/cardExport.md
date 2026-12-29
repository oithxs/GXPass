# useCardExport Hook

`useCardExport` は、名刺を PNG 画像に保存したり、PDF にしたりするカスタム React フックです。

保存する名刺は、`CardExportSheet` が画面の外に実寸（344×208px）で置いている表面と裏面です。プレビューと同じ `CardFront` / `CardBack` を使うので、保存結果はプレビューと同じ見た目になります。

## 使い方

```tsx
import { useCardExport } from '../../../hooks/cardExport';
import CardExportSheet from '../CardExportSheet/CardExportSheet';

const CardTab = ({ data, settings }) => {
  const { frontRef, backRef, exportPng, exportPdf, status } = useCardExport(data, settings);
  const busy = status === 'exporting' || status === 'printing';

  return (
    <>
      <button onClick={exportPng} disabled={busy}>PNGで保存</button>
      <button onClick={exportPdf} disabled={busy}>PDFで保存（印刷用）</button>
      <CardExportSheet data={data} settings={settings} frontRef={frontRef} backRef={backRef} />
    </>
  );
};
```

## パラメータ

| パラメータ | 型                 | 説明                                                                 |
| ---------- | ------------------ | -------------------------------------------------------------------- |
| `data`     | `BusinessCardData` | 名刺に載せるデータ。ファイル名には `userName` を使う                 |
| `settings` | `CardSettings`     | 名刺の設定（テーマと、表示する項目）                                 |

`data` と `settings` は、中身が同じ間は同じオブジェクトを渡す（`useMemo` や `useState` の値など）。変わったかどうかで、残しておいたファイルを使えるかを決めているため（下の「共有メニューの時間切れ」）。

## 戻り値

| プロパティ  | 型                                           | 説明                                                         |
| ----------- | -------------------------------------------- | ------------------------------------------------------------ |
| `frontRef`  | `RefObject<HTMLDivElement \| null>`          | 表面の要素。`CardExportSheet` に渡す                         |
| `backRef`   | `RefObject<HTMLDivElement \| null>`          | 裏面の要素。`CardExportSheet` に渡す                         |
| `exportPng` | `() => Promise<void>`                        | `gxpass-{userName}-front.png` と `-back.png` を保存する（iPhone・iPad では共有メニューを開く） |
| `exportPdf` | `() => Promise<void>`                        | 印刷画面を開く。ユーザーが「PDFに保存」を選ぶと PDF になる。iPhone・iPad では `gxpass-{userName}.pdf` を作って共有メニューを開く |
| `status`    | `'idle' \| 'exporting' \| 'printing' \| 'ready' \| 'done' \| 'error'` | 保存の状態。`exporting` はファイルの作成中、`printing` は印刷画面を開くまで、`ready` は共有メニューの時間切れで、もう一度押すのを待っている間、`done` は PNG のダウンロード後 |
| `error`     | `string \| null`                             | PNG の保存や、印刷画面を開くのに失敗したときのメッセージ     |

## しくみ

- **PNG**：`html-to-image` で、名刺の要素を 1075×650px（91×55mm を 300dpi）の画像にする。
  - 書き出す前に `document.fonts.ready` を待つ（フォントが読み込まれる前だと、別のフォントで画像になる）。
  - 名刺の複製を作り、アバターと QR を自分で取得したデータ URL に差し替えてから書き出す。`html-to-image` に任せると、一度失敗した画像を失敗のまま覚えてしまい、押し直しても保存できないため。画像が 10 秒たっても届かなければ、`status` を `error` にする（iPhone・iPad の PDF も同じ）。
  - `includeStyleProperties` で `corner-` から始まるプロパティを除く。Safari（WebKit）で角丸が消えるのを防ぐため。
  - iOS Safari では 1 回目に画像やフォントが抜けることがあるので、2 回作って 2 回目を使う。
  - iPhone・iPad では、ダウンロードの代わりに共有メニューを開き、2 枚をまとめて渡す（`utils/shareFiles.ts`）。「画像を保存」を選ぶと「写真」に入る。共有メニューは https のページでしか使えないので、http で開いたときはダウンロードになる。
  - 2 枚続けてダウンロードすると止めるブラウザがあるので、2 枚目を少し遅らせる。Chrome では「複数ファイルのダウンロードを許可しますか」と聞かれることがある。
- **PDF（iPhone・iPad 以外）**：`status` を `printing` にし、`body` に `bc-printing` クラスを付けて `window.print()` を呼ぶ。
  - `CardExportSheet.css` の印刷用スタイルが、名刺以外を隠し、1 面を 1 ページ（91×55mm）にする。
  - 用紙サイズは名前付きページ（`@page bc-card`）にしているので、ほかのページを印刷するときには影響しない。
  - 印刷の前に、フォントと画像の読み込みを待つ。画像が 10 秒たっても届かなければ、`status` を `error` にする。
  - `bc-printing` は、名刺のタブを閉じるときに外す（`afterprint` では外さない。iOS Safari では印刷する内容が作られる前に届くことがあるため）。印刷画面を開けなかったときはすぐに外し、`status` を `error` にする。
- **PDF（iPhone・iPad）**：印刷画面だと用紙が A4 になり、保存の仕方も分かりにくいので、PDF のファイルを作って共有メニューに渡す。
  - 表と裏を 600dpi の JPEG にし、`utils/imagePdf.ts` で 1 面 1 ページ（91×55mm）の PDF にまとめる。画像なので、PDF の中の文字は選択できない。
  - 共有メニューが使えないとき（http のページなど）は、ほかの環境と同じく印刷画面を開く。
- **共有メニューの時間切れ（iPhone・iPad）**：Safari は、ボタンを押してから約 5 秒を過ぎると共有メニューを開かせない（`NotAllowedError`）。
  - 画像の用意に時間がかかって断られたら、作ったファイルを残して `status` を `ready` にする。同じボタンをもう一度押すと、作り直さずにすぐ共有メニューを開く。
  - `data` か `settings` が変わったら、残したファイルは使わずに作り直す。
  - 残したファイルでも断られたら、時間切れではないので `status` を `error` にする。

## 注意点

- 保存の途中（`exporting`・`printing`）は、保存ボタンと設定パネルを無効にする。途中で設定を変えると表と裏が違うデザインになり、続けて押すと印刷画面が 2 回開くため。
- アバターを読み込めなかったときは、`CardTab` がプレビューと保存用の両方を代わりの画像に切り替える。
- 名刺の画像（アバター）は別のドメイン（GitHub）から読み込んでいる。画像に書き出せるよう、`CardFront` の `<img>` には `crossOrigin="anonymous"` を付けている。
- QR が用意できていない名刺を保存しないよう、`CardTab` では QR が `ready` になるまで保存ボタンを押せないようにしている。
- 用紙サイズの指定（`@page`）が効かないブラウザでは、名刺が A4 などの用紙に印刷される。
