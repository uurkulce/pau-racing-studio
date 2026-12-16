// =========================================================
// print.js — Baskı çıktısı: gerçek ölçülü PDF ve DPI bilgili PNG
// =========================================================

const enc = new TextEncoder();
const pt = (mm) => ((mm * 72) / 25.4).toFixed(3);

/**
 * JPEG sayfalardan PDF üretir. Her sayfa (genişlik+2*bleed)×(yükseklik+2*bleed) mm'dir,
 * TrimBox kesim ölçüsünü gösterir.
 * pages: [{ jpeg: Uint8Array, pxW, pxH }]
 */
export function makePdf(pages, { wMm, hMm, bleedMm = 0 }) {
  const chunks = [];
  const offsets = [];
  let length = 0;
  const push = (data) => {
    const b = typeof data === "string" ? enc.encode(data) : data;
    chunks.push(b);
    length += b.length;
  };
  const obj = (id, dict, stream) => {
    offsets[id] = length;
    push(`${id} 0 obj\n${dict}\n`);
    if (stream) { push("stream\n"); push(stream); push("\nendstream\n"); }
    push("endobj\n");
  };

  const W = pt(wMm + 2 * bleedMm), H = pt(hMm + 2 * bleedMm);
  const trim = `[${pt(bleedMm)} ${pt(bleedMm)} ${pt(wMm + bleedMm)} ${pt(hMm + bleedMm)}]`;
  push("%PDF-1.4\n");
  obj(1, "<< /Type /Catalog /Pages 2 0 R >>");
  obj(2, `<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_, i) => `${3 + i * 3} 0 R`).join(" ")}] >>`);
  pages.forEach((p, i) => {
    const id = 3 + i * 3;
    const content = enc.encode(`q ${W} 0 0 ${H} 0 0 cm /Im0 Do Q`);
    obj(id, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /BleedBox [0 0 ${W} ${H}] /TrimBox ${trim} /Resources << /XObject << /Im0 ${id + 2} 0 R >> >> /Contents ${id + 1} 0 R >>`);
    obj(id + 1, `<< /Length ${content.length} >>`, content);
    obj(id + 2, `<< /Type /XObject /Subtype /Image /Width ${p.pxW} /Height ${p.pxH} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${p.jpeg.length} >>`, p.jpeg);
  });
  const count = 3 + pages.length * 3;
  const xref = length;
  push(`xref\n0 ${count}\n0000000000 65535 f \n`);
  for (let i = 1; i < count; i++) push(`${String(offsets[i]).padStart(10, "0")} 00000 n \n`);
  push(`trailer\n<< /Size ${count} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  return new Blob(chunks, { type: "application/pdf" });
}

function crc32(bytes) {
  let c = ~0;
  for (const b of bytes) {
    c ^= b;
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return ~c >>> 0;
}

/** PNG'ye DPI bilgisi (pHYs) ekler; baskıda gerçek ölçüde açılır */
export async function withDpi(blob, dpi) {
  const src = new Uint8Array(await blob.arrayBuffer());
  const chunk = new Uint8Array(21);
  const v = new DataView(chunk.buffer);
  v.setUint32(0, 9);
  chunk.set(enc.encode("pHYs"), 4);
  const ppm = Math.round(dpi / 0.0254);
  v.setUint32(8, ppm);
  v.setUint32(12, ppm);
  chunk[16] = 1;
  v.setUint32(17, crc32(chunk.subarray(4, 17)));
  // IHDR her zaman ilk 33 bayttır
  return new Blob([src.subarray(0, 33), chunk, src.subarray(33)], { type: "image/png" });
}
