export interface PdfPageImage {
  jpeg: Blob;
  width: number; // 画像の幅（px）
  height: number; // 画像の高さ（px）
}

const POINTS_PER_MM = 72 / 25.4;

// JPEG を 1 ページに 1 枚ずつ、用紙いっぱいに置いた PDF を作る。
// PDF は JPEG をそのまま中に入れられるので、ライブラリを使わずに組み立てている。
export const createImagePdf = (
  images: PdfPageImage[],
  pageWidthMm: number,
  pageHeightMm: number,
): Blob => {
  const width = (pageWidthMm * POINTS_PER_MM).toFixed(3);
  const height = (pageHeightMm * POINTS_PER_MM).toFixed(3);

  const parts: (string | Blob)[] = [];
  const offsets: number[] = []; // 各オブジェクトが、ファイルの先頭から何バイト目にあるか
  let size = 0;

  // 文字列は半角英数字と記号だけなので、文字数がそのままバイト数になる
  const write = (part: string | Blob) => {
    parts.push(part);
    size += typeof part === 'string' ? part.length : part.size;
  };
  const writeObject = (...body: (string | Blob)[]) => {
    offsets.push(size);
    write(`${offsets.length} 0 obj\n`);
    body.forEach(write);
    write('\nendobj\n');
  };

  // オブジェクトの番号：1 は全体、2 はページの一覧、3 からは 1 ページにつき 3 つ（ページ・描き方・画像）
  const pageNumber = (index: number) => 3 + index * 3;

  write('%PDF-1.4\n');
  writeObject('<< /Type /Catalog /Pages 2 0 R >>');
  const kids = images.map((_, i) => `${pageNumber(i)} 0 R`).join(' ');
  writeObject(`<< /Type /Pages /Kids [${kids}] /Count ${images.length} >>`);

  images.forEach((image, i) => {
    const page = pageNumber(i);
    const draw = `q ${width} 0 0 ${height} 0 0 cm /Card Do Q`;
    writeObject(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${width} ${height}] ` +
        `/Contents ${page + 1} 0 R /Resources << /XObject << /Card ${page + 2} 0 R >> >> >>`,
    );
    writeObject(`<< /Length ${draw.length} >>\nstream\n${draw}\nendstream`);
    writeObject(
      `<< /Type /XObject /Subtype /Image /Width ${image.width} /Height ${image.height} ` +
        `/ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${image.jpeg.size} >>\nstream\n`,
      image.jpeg,
      '\nendstream',
    );
  });

  // 最後に、各オブジェクトの位置の一覧を書く（1 行 20 バイトと決まっている）
  const tableStart = size;
  const rows = offsets.map((offset) => `${String(offset).padStart(10, '0')} 00000 n \n`).join('');
  const count = offsets.length + 1;
  write(`xref\n0 ${count}\n0000000000 65535 f \n${rows}`);
  write(`trailer\n<< /Size ${count} /Root 1 0 R >>\nstartxref\n${tableStart}\n%%EOF\n`);

  return new Blob(parts, { type: 'application/pdf' });
};
