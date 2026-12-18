// =========================================================
// render.js — Şablonların canvas üzerine çizimi.
// Tüm ölçüler "taban" piksel cinsinden (ör. 1080x1350).
// Önizleme ve 2x dışa aktarma aynı fonksiyonu farklı ölçekle çağırır.
// =========================================================

import qrcode from "qrcode-generator";

export const C = {
  cyan: "#06c1e9",
  cyanDark: "#039ec0",
  navy: "#10213d",
  navy2: "#1a3157",
  silver: "#bababa",
  black: "#0c0c0e",
  black2: "#14171e",
  black3: "#252a35",
  white: "#ffffff",
  g300: "#d3d8e0",
  g500: "#6b7280",
};

const DISPLAY = '"Barlow Condensed", "Arial Narrow", sans-serif';
const BODY = 'Inter, "Segoe UI", sans-serif';

// Türkçe büyük harf (i → İ); "Racing" için İngilizce (i → I); @hesap adları olduğu gibi kalır
const up = (s) => (s || "").split(/(@[\w.]+|\bracing\b)/i).map((p, i) => (i % 2 ? (p.startsWith("@") ? p : p.toUpperCase()) : p.toLocaleUpperCase("tr-TR"))).join("");

// ---------- Yardımcılar ----------

/** Fotoğrafın tamamının alana sığdığı yakınlaştırma değeri (1 = alanı tam doldurur) */
export function fitZoom(img, rect) {
  const iw = img.naturalWidth || img.width;
  const ih = img.naturalHeight || img.height;
  return Math.min(rect.w / iw, rect.h / ih) / Math.max(rect.w / iw, rect.h / ih);
}

/** Fotoğrafı bir alana "cover" mantığıyla yerleştirir (zoom < 1 ise alanın içinde küçülür); crop = {zoom, x, y} (x,y: 0..1 odak noktası) */
export function coverPlacement(img, rect, crop) {
  const iw = img.naturalWidth || img.width;
  const ih = img.naturalHeight || img.height;
  const s = Math.max(rect.w / iw, rect.h / ih) * Math.max(fitZoom(img, rect), crop.zoom || 1);
  const dw = iw * s;
  const dh = ih * s;
  let dx = rect.x + rect.w / 2 - crop.x * dw;
  let dy = rect.y + rect.h / 2 - crop.y * dh;
  const within = (v, a, b) => Math.min(Math.max(a, b), Math.max(Math.min(a, b), v));
  dx = within(dx, rect.x, rect.x + rect.w - dw);
  dy = within(dy, rect.y, rect.y + rect.h - dh);
  return { dx, dy, dw, dh };
}

/** Odak noktasını, fotoğraf alanın dışına taşmayacak şekilde sınırlar */
export function clampCrop(crop, info) {
  if (!info) return crop;
  const { rect, dw, dh } = info;
  const hx = rect.w / 2 / dw;
  const hy = rect.h / 2 / dh;
  crop.x = Math.min(Math.max(hx, 1 - hx), Math.max(Math.min(hx, 1 - hx), crop.x));
  crop.y = Math.min(Math.max(hy, 1 - hy), Math.max(Math.min(hy, 1 - hy), crop.y));
  return crop;
}

function drawPhoto(ctx, img, rect, crop, info, clip) {
  const p = coverPlacement(img, rect, crop);
  ctx.save();
  ctx.beginPath();
  if (clip) clip(ctx);
  else ctx.rect(rect.x, rect.y, rect.w, rect.h);
  ctx.clip();
  // Düz zemin: fotoğraf küçültüldüğünde ya da şeffaf PNG olduğunda temiz bir çerçeve kalır
  ctx.fillStyle = C.navy;
  ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
  ctx.drawImage(img, p.dx, p.dy, p.dw, p.dh);
  ctx.restore();
  info.photo = { rect, dw: p.dw, dh: p.dh, minZoom: fitZoom(img, rect) };
}

function font(weight, size, family = DISPLAY, style = "normal") {
  return `${style} ${weight} ${size}px ${family}`;
}

/** Metni satırlara böler. "\n" ile elle satır kırılabilir. */
function wrapLines(ctx, text, maxW) {
  const out = [];
  for (const para of String(text || "").split("\n")) {
    const words = para.split(/\s+/).filter(Boolean);
    if (!words.length) { out.push(""); continue; }
    let line = "";
    for (const w of words) {
      const test = line ? line + " " + w : w;
      if (ctx.measureText(test).width <= maxW || !line) line = test;
      else { out.push(line); line = w; }
    }
    out.push(line);
  }
  return out;
}

/** Verilen kutuya sığana kadar yazı boyutunu küçültür */
function fitText(ctx, text, o) {
  const { weight = 800, family = DISPLAY, style = "normal", maxW, maxLines, lh = 0.95, upper = false } = o;
  const t = upper ? up(text) : text || "";
  let size = o.size;
  const min = o.min || size * 0.4;
  let lines;
  for (;;) {
    ctx.font = font(weight, size, family, style);
    lines = wrapLines(ctx, t, maxW);
    const widest = Math.max(0, ...lines.map((l) => ctx.measureText(l).width));
    if ((lines.length <= maxLines && widest <= maxW) || size <= min) break;
    size = Math.max(min, size * 0.94);
  }
  if (lines.length > maxLines) {
    lines = lines.slice(0, maxLines);
    lines[maxLines - 1] = lines[maxLines - 1].replace(/\s*\S*$/, "") + "…";
  }
  const lineH = size * lh;
  return { lines, size, lineH, height: t.trim() ? lines.length * lineH : 0, font: font(weight, size, family, style) };
}

function drawFit(ctx, fit, x, y, color, align = "left") {
  ctx.font = fit.font;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = "top";
  fit.lines.forEach((l, i) => ctx.fillText(l, x, y + i * fit.lineH));
}

/** Logo / sponsor görselini yükseklik (ya da kutu) ile çizer */
function drawContained(ctx, asset, x, y, w, h, align = "center") {
  if (!asset) return null;
  const r = asset.ratio;
  let dw = w, dh = w / r;
  if (dh > h) { dh = h; dw = h * r; }
  let dx = x + (w - dw) / 2;
  if (align === "left") dx = x;
  if (align === "right") dx = x + w - dw;
  const dy = y + (h - dh) / 2;
  ctx.drawImage(asset.img, dx, dy, dw, dh);
  return { dx, dy, dw, dh };
}

function drawGrid(ctx, x, y, w, h, step, u, alpha = 1) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.lineWidth = Math.max(1, 1.5 * u);
  for (const [s, a] of [[step / 4, 0.045], [step, 0.1]]) {
    ctx.strokeStyle = `rgba(6,193,233,${a * alpha})`;
    ctx.beginPath();
    for (let gx = x; gx <= x + w; gx += s) { ctx.moveTo(gx, y); ctx.lineTo(gx, y + h); }
    for (let gy = y; gy <= y + h; gy += s) { ctx.moveTo(x, gy); ctx.lineTo(x + w, gy); }
    ctx.stroke();
  }
  ctx.restore();
}

function drawChecker(ctx, x, y, w, h, cell) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  const rows = Math.ceil(h / cell);
  const cols = Math.ceil(w / cell);
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      ctx.fillStyle = (r + c) % 2 ? C.black : C.white;
      ctx.fillRect(x + c * cell, y + r * cell, cell, cell);
    }
  ctx.restore();
}

/** Logodaki hız izine benzeyen eğik çubuklar (sağdan sola sönerek) */
function drawSpeedTrail(ctx, x, y, w, h, color, count = 7, alpha = 1) {
  const slant = h * 0.22;
  const gap = w / count;
  ctx.save();
  ctx.fillStyle = color;
  for (let i = 0; i < count; i++) {
    const bw = gap * (0.25 + 0.55 * (i / (count - 1)));
    const bx = x + i * gap + (gap - bw);
    ctx.globalAlpha = alpha * (0.12 + 0.88 * (i / (count - 1)));
    ctx.beginPath();
    ctx.moveTo(bx + slant, y);
    ctx.lineTo(bx + slant + bw, y);
    ctx.lineTo(bx + bw, y + h);
    ctx.lineTo(bx, y + h);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function drawEyebrow(ctx, text, x, y, u, align = "left", color = C.cyan) {
  if (!text) return 0;
  const size = 30 * u;
  ctx.save();
  ctx.font = font(600, size);
  ctx.letterSpacing = `${size * 0.2}px`;
  ctx.textBaseline = "top";
  ctx.fillStyle = color;
  const t = up(text);
  const tw = ctx.measureText(t).width;
  const bar = 40 * u, gap = 16 * u, bh = 5 * u;
  const barY = y + size * 0.42;
  if (align === "center") {
    const total = bar * 2 + gap * 2 + tw;
    const sx = x - total / 2;
    ctx.fillRect(sx, barY, bar, bh);
    ctx.textAlign = "left";
    ctx.fillText(t, sx + bar + gap, y);
    ctx.fillRect(sx + bar + gap * 2 + tw, barY, bar, bh);
  } else {
    ctx.fillRect(x, barY, bar, bh);
    ctx.textAlign = "left";
    ctx.fillText(t, x + bar + gap, y);
  }
  ctx.restore();
  return size * 1.1;
}

function smallText(ctx, text, x, y, u, color, align = "left", size = 30) {
  ctx.save();
  ctx.font = font(600, size * u);
  ctx.letterSpacing = `${size * u * 0.12}px`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = "top";
  ctx.fillText(up(text), x, y);
  const w = ctx.measureText(up(text)).width;
  ctx.restore();
  return w;
}

function navyBackground(ctx, W, H, u) {
  ctx.fillStyle = C.navy;
  ctx.fillRect(0, 0, W, H);
  const g = ctx.createRadialGradient(W * 0.5, H * 0.45, 0, W * 0.5, H * 0.45, Math.max(W, H) * 0.75);
  g.addColorStop(0, "rgba(26,49,87,1)");
  g.addColorStop(1, "rgba(12,12,14,1)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  drawGrid(ctx, 0, 0, W, H, 120 * u, u);
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

/** Fotoğraf yokken görünen yer tutucu */
function photoPlaceholder(ctx, rect, u, clip) {
  ctx.save();
  ctx.beginPath();
  if (clip) clip(ctx); else ctx.rect(rect.x, rect.y, rect.w, rect.h);
  ctx.clip();
  ctx.fillStyle = C.black2;
  ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
  drawGrid(ctx, rect.x, rect.y, rect.w, rect.h, 120 * u, u, 1.4);
  ctx.font = font(600, 34 * u);
  ctx.letterSpacing = `${6 * u}px`;
  ctx.fillStyle = "rgba(6,193,233,0.55)";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("FOTOĞRAF EKLEYİN", rect.x + rect.w / 2, rect.y + rect.h / 2);
  ctx.restore();
}

// Damalı bayrak: kapakta (başlangıç) solda, kapanışta (bitiş) sağda
// Bayraklar slaytın rolünü gösterir: başlangıç bayrağı yalnızca kaydırmalı gönderinin ilk slaytında,
// bitiş bayrağı yalnızca kapanış slaytında. Tek görsellik paylaşımda bayrak olmaz.
let startFlag = false; // renderFormat ayarlar

/** Kaydırmalı gönderide ilerleme çubuğu; son slayt (kapanış kapalıysa) kapanışın bitiş şeridini alır */
function progressBar(ctx, W, H, u, slide) {
  if (slide.total < 2) return;
  if (slide.index >= slide.total - 1) return bottomStrip(ctx, W, H, u, "right");
  const h = 10 * u, done = W * ((slide.index + 1) / slide.total);
  ctx.fillStyle = C.cyan;
  ctx.fillRect(0, H - h, done, h);
  ctx.fillStyle = "rgba(255,255,255,0.18)";
  ctx.fillRect(done, H - h, W - done, h);
}

function bottomStrip(ctx, W, H, u, side = "left") {
  const h = 14 * u;
  if (side === "right") { // camgöbeği şerit yalnızca kapanışta
    ctx.fillStyle = C.cyan;
    ctx.fillRect(0, H - h, W, h);
  }
  if (side === "right" || startFlag) drawChecker(ctx, side === "left" ? 0 : W - 168 * u, H - h * 3, 168 * u, h * 3, h);
}

function sponsorAsset(data, assets) {
  return data.sponsorId ? assets.sponsors[data.sponsorId] : null;
}

/** Beyaz plaka içinde sponsor logosu (logo yoksa adı) */
function drawSponsorPlate(ctx, data, assets, x, y, w, h, u) {
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.45)";
  ctx.shadowBlur = 40 * u;
  ctx.shadowOffsetY = 14 * u;
  ctx.fillStyle = C.white;
  roundRect(ctx, x, y, w, h, 18 * u);
  ctx.fill();
  ctx.restore();
  // camgöbeği köşe
  ctx.fillStyle = C.cyan;
  ctx.fillRect(x + 28 * u, y + h - 7 * u, 90 * u, 7 * u);
  const a = sponsorAsset(data, assets);
  const px = w * 0.12, py = h * 0.2;
  if (a) drawContained(ctx, a, x + px, y + py, w - px * 2, h - py * 2);
  else {
    const fit = fitText(ctx, data.sponsorName || "SPONSOR", { size: 90 * u, maxW: w - px * 2, maxLines: 1, upper: true });
    drawFit(ctx, fit, x + w / 2, y + (h - fit.size) / 2, C.navy, "center");
  }
}

// ---------- Şablonlar ----------

function drawEvent(ctx, W, H, d, assets, crop, info, safe) {
  const u = Math.min(W, H) / 1080;
  const pad = 72 * u;
  const full = { x: 0, y: 0, w: W, h: H };
  ctx.fillStyle = C.black;
  ctx.fillRect(0, 0, W, H);
  if (assets.photo) drawPhoto(ctx, assets.photo, full, crop, info);
  else photoPlaceholder(ctx, full, u);

  // Okunabilirlik gradyanları
  let g = ctx.createLinearGradient(0, H * 0.3, 0, H);
  g.addColorStop(0, "rgba(12,12,14,0)");
  g.addColorStop(0.55, "rgba(12,12,14,0.78)");
  g.addColorStop(1, "rgba(12,12,14,0.97)");
  ctx.fillStyle = g;
  ctx.fillRect(0, H * 0.3, W, H * 0.7);
  g = ctx.createLinearGradient(0, 0, 0, safe.top + 260 * u);
  g.addColorStop(0, "rgba(12,12,14,0.7)");
  g.addColorStop(1, "rgba(12,12,14,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, safe.top + 260 * u);

  // Üst: logo + tarih
  const topY = safe.top + pad * 0.85;
  const logoH = 74 * u;
  drawContained(ctx, assets.logo, pad, topY, 360 * u, logoH, "left");
  if (d.date) smallText(ctx, d.date, W - pad, topY + logoH / 2 - 16 * u, u, C.white, "right", 32);

  // Alt blok — aşağıdan yukarı hesapla
  const maxW = W - pad * 2;
  const bottom = H - safe.bottom - pad - 14 * u;
  const footH = 34 * u;
  const sub = fitText(ctx, d.subtitle, { size: 36 * u, min: 26 * u, weight: 400, family: BODY, maxW, maxLines: 3, lh: 1.35 });
  const title = fitText(ctx, d.title, { size: 138 * u, min: 60 * u, maxW, maxLines: 3, lh: 0.92, upper: true });
  const eyeH = d.eyebrow ? 30 * u * 1.1 + 22 * u : 0;
  const gapTS = sub.height ? 26 * u : 0;
  const total = eyeH + title.height + gapTS + sub.height + 44 * u + footH;
  let y = bottom - total;

  if (d.eyebrow) { drawEyebrow(ctx, d.eyebrow, pad, y, u); y += eyeH; }
  drawFit(ctx, title, pad, y, C.white); y += title.height + gapTS;
  drawFit(ctx, sub, pad, y, C.g300); y += sub.height + 44 * u;

  // Alt satır: konum + hesap
  ctx.fillStyle = C.black3;
  ctx.fillRect(pad, y - 22 * u, maxW, 2 * u);
  if (d.location) {
    ctx.fillStyle = C.cyan;
    ctx.fillRect(pad, y + 8 * u, 14 * u, 14 * u);
    smallText(ctx, d.location, pad + 30 * u, y, u, C.silver, "left", 30);
  }
  if (d.handle) smallText(ctx, d.handle, W - pad, y, u, C.white, "right", 30);

  bottomStrip(ctx, W, H, u);
}

function drawSponsor(ctx, W, H, d, assets, crop, info, safe) {
  const u = Math.min(W / 1080, H / 1350); // kare formatta yazılar taşmasın
  const pad = 72 * u;
  navyBackground(ctx, W, H, u);

  const story = H / W > 1.6;
  const seam = H * (story ? 0.44 : 0.46);
  const tilt = 70 * u;
  const rect = { x: 0, y: 0, w: W, h: seam + tilt };
  const clip = (c) => { c.moveTo(0, 0); c.lineTo(W, 0); c.lineTo(W, seam - tilt); c.lineTo(0, seam + tilt); c.closePath(); };
  if (assets.photo) drawPhoto(ctx, assets.photo, rect, crop, info, clip);
  else photoPlaceholder(ctx, rect, u, clip);

  // Fotoğraf üstü gradyan (logo için)
  const g = ctx.createLinearGradient(0, 0, 0, safe.top + 240 * u);
  g.addColorStop(0, "rgba(12,12,14,0.7)");
  g.addColorStop(1, "rgba(12,12,14,0)");
  ctx.save(); ctx.beginPath(); clip(ctx); ctx.clip();
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, safe.top + 240 * u);
  ctx.restore();

  // Ek çizgisi
  ctx.strokeStyle = C.cyan;
  ctx.lineWidth = 8 * u;
  ctx.beginPath(); ctx.moveTo(0, seam + tilt); ctx.lineTo(W, seam - tilt); ctx.stroke();

  drawContained(ctx, assets.logo, pad, safe.top + pad * 0.85, 340 * u, 70 * u, "left");

  // Sponsor plakası — ek çizgisinin üzerine oturur
  const pw = Math.min(W * (story ? 0.74 : 0.66), (story ? 800 : 720) * u);
  const ph = (story ? 260 : 230) * u;
  const px = (W - pw) / 2;
  const py = seam - ph / 2;
  drawSponsorPlate(ctx, d, assets, px, py, pw, ph, u);

  // Metinler
  const maxW = W - pad * 2.4;
  let y = py + ph + 64 * u;
  if (d.eyebrow) { drawEyebrow(ctx, d.eyebrow, W / 2, y, u, "center"); y += 30 * u * 1.1 + 24 * u; }
  const bottomLimit = H - safe.bottom - pad - 60 * u;
  const room = bottomLimit - y;
  const title = fitText(ctx, d.title, { size: (story ? 128 : 104) * u, min: 52 * u, maxW, maxLines: 3, lh: 0.94, upper: true });
  const sub = fitText(ctx, d.subtitle, { size: (story ? 38 : 33) * u, min: 24 * u, weight: 400, family: BODY, maxW, maxLines: story ? 5 : 3, lh: 1.4 });
  const block = title.height + (sub.height ? 24 * u + sub.height : 0);
  y += Math.max(0, (room - block) / 2) * (story ? 0.7 : 0.25);
  drawFit(ctx, title, W / 2, y, C.white, "center");
  y += title.height + 24 * u;
  drawFit(ctx, sub, W / 2, y, C.g300, "center");

  // Alt
  const fy = H - safe.bottom - pad - 10 * u;
  if (d.handle) smallText(ctx, d.handle, W / 2, fy, u, C.silver, "center", 28);
  bottomStrip(ctx, W, H, u);
}

function drawSpecial(ctx, W, H, d, assets, crop, info, safe) {
  const u = Math.min(W, H) / 1080;
  const pad = 72 * u;
  navyBackground(ctx, W, H, u);
  drawSpeedTrail(ctx, -60 * u, H * 0.1, W * 0.55, 260 * u, C.cyan, 8, 0.07);
  drawSpeedTrail(ctx, W * 0.5, H * 0.78, W * 0.6, 200 * u, C.cyan, 8, 0.06);

  // Köşe çerçeveleri
  const cl = 64 * u, cw = 6 * u, ci = 40 * u;
  ctx.fillStyle = C.cyan;
  const ty = safe.top + ci, by = H - safe.bottom - ci;
  [[ci, ty, 1, 1], [W - ci, ty, -1, 1], [ci, by, 1, -1], [W - ci, by, -1, -1]].forEach(([x, y, sx, sy]) => {
    ctx.fillRect(sx > 0 ? x : x - cl, sy > 0 ? y : y - cw, cl, cw);
    ctx.fillRect(sx > 0 ? x : x - cw, sy > 0 ? y : y - cl, cw, cl);
  });

  const maxW = W - pad * 2.4;
  const top = safe.top + pad * 1.2;
  const logoH = 66 * u;
  drawContained(ctx, assets.logo, (W - 340 * u) / 2, top, 340 * u, logoH);

  const hasPhoto = !!assets.photo;
  const date = fitText(ctx, d.date, { size: (hasPhoto ? 150 : 230) * u, min: 70 * u, maxW, maxLines: 2, lh: 0.9, upper: true, style: "italic" });
  const title = fitText(ctx, d.title, { size: (hasPhoto ? 88 : 110) * u, min: 46 * u, maxW, maxLines: 3, lh: 0.95, upper: true });
  const sub = fitText(ctx, d.subtitle, { size: 33 * u, min: 24 * u, weight: 400, family: BODY, maxW, maxLines: 4, lh: 1.4 });
  const eyeH = d.eyebrow ? 30 * u * 1.1 + 26 * u : 0;
  const textH = eyeH + date.height + 18 * u + title.height + (sub.height ? 28 * u + sub.height : 0);

  const footY = H - safe.bottom - pad - 20 * u;
  const contentTop = top + logoH + 56 * u;
  const contentBottom = footY - 48 * u;
  let y;
  if (hasPhoto) {
    const ph = Math.max(220 * u, contentBottom - contentTop - textH - 60 * u);
    const pw = W - pad * 2.4;
    const rect = { x: (W - pw) / 2, y: contentTop, w: pw, h: ph };
    // Gölge çerçeve
    ctx.strokeStyle = C.cyan;
    ctx.lineWidth = 4 * u;
    ctx.strokeRect(rect.x + 18 * u, rect.y + 18 * u, rect.w, rect.h);
    drawPhoto(ctx, assets.photo, rect, crop, info);
    y = rect.y + rect.h + 60 * u;
  } else {
    y = contentTop + Math.max(0, (contentBottom - contentTop - textH) / 2);
  }
  if (d.eyebrow) { drawEyebrow(ctx, d.eyebrow, W / 2, y, u, "center"); y += eyeH; }
  drawFit(ctx, date, W / 2, y, C.cyan, "center"); y += date.height + 18 * u;
  drawFit(ctx, title, W / 2, y, C.white, "center"); y += title.height + 28 * u;
  drawFit(ctx, sub, W / 2, y, C.g300, "center");

  if (d.handle) smallText(ctx, d.handle, W / 2, footY, u, C.silver, "center", 28);
  bottomStrip(ctx, W, H, u);
}

// Yatay (ör. LinkedIn 1200x627) — tüm şablonlar için ortak düzen:
// solda metin paneli, sağda eğik kesimli fotoğraf.
function drawLandscape(ctx, W, H, d, assets, crop, info, kind) {
  const u = H / 627 * 0.62; // 627 yükseklikte ~0.62 → yazılar dengeli
  const pad = 56 * u;
  if (kind === "event") { ctx.fillStyle = C.black; ctx.fillRect(0, 0, W, H); drawGrid(ctx, 0, 0, W, H, 120 * u, u); }
  else navyBackground(ctx, W, H, u);

  const split = W * 0.47;
  const tilt = 60 * u;
  const rect = { x: split - tilt, y: 0, w: W - split + tilt, h: H };
  const clip = (c) => { c.moveTo(split + tilt, 0); c.lineTo(W, 0); c.lineTo(W, H); c.lineTo(split - tilt, H); c.closePath(); };
  if (assets.photo) drawPhoto(ctx, assets.photo, rect, crop, info, clip);
  else photoPlaceholder(ctx, rect, u, clip);
  ctx.strokeStyle = C.cyan;
  ctx.lineWidth = 8 * u;
  ctx.beginPath(); ctx.moveTo(split + tilt, 0); ctx.lineTo(split - tilt, H); ctx.stroke();

  const maxW = split - tilt - pad * 1.6;
  let y = pad;
  drawContained(ctx, assets.logo, pad, y, 300 * u, 60 * u, "left");
  y += 60 * u + 52 * u;

  if (kind === "sponsor") {
    const pw = Math.min(maxW, 520 * u), ph = 170 * u;
    drawSponsorPlate(ctx, d, assets, pad, y, pw, ph, u);
    y += ph + 44 * u;
  }
  if (d.eyebrow) { drawEyebrow(ctx, d.eyebrow, pad, y, u); y += 30 * u * 1.1 + 20 * u; }
  if (kind === "special" && d.date) {
    const date = fitText(ctx, d.date, { size: 130 * u, min: 60 * u, maxW, maxLines: 1, lh: 0.95, upper: true, style: "italic" });
    drawFit(ctx, date, pad, y, C.cyan); y += date.height + 10 * u;
  }
  const bottom = H - pad - 40 * u;
  const room = bottom - y;
  const title = fitText(ctx, d.title, { size: (kind === "event" ? 110 : 84) * u, min: 44 * u, maxW, maxLines: 3, lh: 0.93, upper: true });
  drawFit(ctx, title, pad, y, C.white); y += title.height + 20 * u;
  const subLines = Math.max(0, Math.floor((room - title.height - 20 * u) / (30 * u * 1.4)));
  if (subLines > 0) {
    const sub = fitText(ctx, d.subtitle, { size: 30 * u, min: 22 * u, weight: 400, family: BODY, maxW, maxLines: Math.min(3, subLines), lh: 1.4 });
    drawFit(ctx, sub, pad, y, C.g300);
  }
  const fy = H - pad - 14 * u;
  const foot = [kind === "event" ? d.date : null, kind === "event" ? d.location : null, d.handle].filter(Boolean).join("  ·  ");
  if (foot) smallText(ctx, foot, pad, fy, u, C.silver, "left", 26);
  if (startFlag) drawChecker(ctx, 0, H - 36 * u, 168 * u, 36 * u, 12 * u);
}

// ---------- Duyuru: açık zemin, eğik camgöbeği bant, bilgi kutuları ----------

const PAPER = "#f3f5f8";

/** Eğik camgöbeği bant içinde dev "DUYURU" yazısı */
function announceBand(ctx, text, x, y, w, h, u) {
  const tilt = 34 * u;
  ctx.fillStyle = C.cyan;
  ctx.beginPath();
  ctx.moveTo(x, y + tilt); ctx.lineTo(x + w, y); ctx.lineTo(x + w, y + h - tilt); ctx.lineTo(x, y + h);
  ctx.closePath();
  ctx.fill();
  ctx.save();
  ctx.translate(x + w / 2, y + h / 2);
  ctx.rotate(Math.atan2(-tilt, w));
  const fit = fitText(ctx, text || "Duyuru", { size: (h - tilt) * 0.94, min: 30 * u, maxW: w - 110 * u, maxLines: 1, upper: true, style: "italic" });
  ctx.font = fit.font;
  ctx.fillStyle = C.navy;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(fit.lines[0], 0, fit.size * 0.03);
  ctx.restore();
}

const announceInfo = (d) => [["Tarih", d.date], ["Saat", d.time], ["Yer", d.location]].filter(([, v]) => (v || "").trim());

/** Tarih / saat / yer satırları; yüksekliğini döndürür */
function announceRows(ctx, rows, x, y, w, u, color = C.navy) {
  const rowH = 70 * u;
  rows.forEach(([label, value], i) => {
    const ry = y + i * rowH;
    ctx.fillStyle = "rgba(107,114,128,0.3)";
    ctx.fillRect(x, ry, w, 2 * u);
    smallText(ctx, label, x, ry + 22 * u, u, C.cyanDark, "left", 28);
    const fit = fitText(ctx, value, { size: 42 * u, min: 24 * u, maxW: w - 150 * u, maxLines: 1, upper: true });
    drawFit(ctx, fit, x + 150 * u, ry + 14 * u + (42 * u - fit.size) / 2, color);
  });
  return rows.length * rowH;
}

/** Fotoğraf: sağ üst köşesi kesik kart */
function announcePhoto(ctx, assets, rect, crop, info, u) {
  const cut = 70 * u;
  const shape = (c, dx = 0, dy = 0) => {
    const { x, y, w, h } = rect;
    c.moveTo(x + dx, y + dy); c.lineTo(x + w - cut + dx, y + dy); c.lineTo(x + w + dx, y + cut + dy);
    c.lineTo(x + w + dx, y + h + dy); c.lineTo(x + dx, y + h + dy); c.closePath();
  };
  ctx.fillStyle = C.cyan;
  ctx.beginPath(); shape(ctx, 16 * u, 16 * u); ctx.fill();
  drawPhoto(ctx, assets.photo, rect, crop, info, (c) => shape(c));
}

function drawAnnounce(ctx, W, H, d, assets, crop, info, safe) {
  const u = Math.min(W, H) / 1080;
  const pad = 72 * u;
  const story = H / W > 1.6;
  ctx.fillStyle = PAPER;
  ctx.fillRect(0, 0, W, H);

  const logoY = safe.top + pad * 0.8;
  drawContained(ctx, assets.logoLight, pad, logoY, 340 * u, 70 * u, "left");
  if (d.handle) smallText(ctx, d.handle, W - pad, logoY + 20 * u, u, C.navy, "right", 30);

  const bandY = logoY + 70 * u + 44 * u;
  const bandH = (story ? 290 : 230) * u;
  announceBand(ctx, d.badge, 0, bandY, W, bandH, u);

  // Alt lacivert bölüm (çağrı metni)
  const footH = 150 * u + safe.bottom;
  const footY = H - footH;
  ctx.fillStyle = C.navy;
  ctx.fillRect(0, footY, W, footH);
  if ((d.cta || "").trim()) {
    const cta = fitText(ctx, d.cta, { size: 52 * u, min: 28 * u, maxW: W - pad * 2, maxLines: 1, upper: true });
    drawFit(ctx, cta, W / 2, footY + 75 * u - cta.size / 2 - 6 * u, C.cyan, "center");
  }

  const maxW = W - pad * 2;
  const top = bandY + bandH + 36 * u;
  const bottom = footY - 36 * u;
  const rows = announceInfo(d);
  const rowsH = rows.length * 70 * u;
  const hasPhoto = !!assets.photo;
  const title = fitText(ctx, d.title, { size: (hasPhoto ? 90 : 128) * u, min: 46 * u, maxW, maxLines: 3, lh: 0.94, upper: true });
  const sub = fitText(ctx, d.subtitle, { size: (hasPhoto ? 31 : 38) * u, min: 24 * u, weight: 400, family: BODY, maxW, maxLines: hasPhoto ? 2 : 5, lh: 1.4 });
  const textH = title.height + (sub.height ? 20 * u + sub.height : 0) + (rowsH ? 30 * u + rowsH : 0);

  let y = top;
  if (hasPhoto) {
    const ph = Math.max(180 * u, bottom - top - textH - 56 * u);
    announcePhoto(ctx, assets, { x: pad, y: top, w: maxW - 16 * u, h: ph }, crop, info, u);
    y = top + ph + 56 * u;
  } else {
    y += Math.max(0, (bottom - top - textH) / 2);
  }
  drawFit(ctx, title, pad, y, C.navy); y += title.height;
  if (sub.height) { y += 20 * u; drawFit(ctx, sub, pad, y, "#374151"); y += sub.height; }
  if (rows.length) announceRows(ctx, rows, pad, y + 30 * u, maxW, u);
}

function drawAnnounceLandscape(ctx, W, H, d, assets, crop, info) {
  const u = (H / 627) * 0.62;
  const pad = 56 * u;
  const split = W * 0.55;
  ctx.fillStyle = PAPER;
  ctx.fillRect(0, 0, W, H);
  const rows = announceInfo(d);
  const rect = { x: split, y: 0, w: W - split, h: H };
  if (assets.photo) drawPhoto(ctx, assets.photo, rect, crop, info);
  else { ctx.fillStyle = C.navy; ctx.fillRect(rect.x, 0, rect.w, H); drawGrid(ctx, rect.x, 0, rect.w, H, 120 * u, u); drawSpeedTrail(ctx, rect.x + rect.w * 0.12, H * 0.3, rect.w * 0.76, H * 0.28, C.cyan, 8, 0.5); }
  ctx.fillStyle = C.cyan;
  ctx.fillRect(split, 0, 10 * u, H);

  drawContained(ctx, assets.logoLight, pad, pad * 0.8, 300 * u, 60 * u, "left");
  const bandY = pad * 0.8 + 90 * u;
  const bandH = 165 * u;
  announceBand(ctx, d.badge, 0, bandY, split, bandH, u);

  const maxW = split - pad * 2;
  let y = bandY + bandH + 24 * u;
  const title = fitText(ctx, d.title, { size: 76 * u, min: 38 * u, maxW, maxLines: 2, lh: 0.95, upper: true });
  drawFit(ctx, title, pad, y, C.navy); y += title.height + 16 * u;
  const footY = H - pad - 56 * u;
  const lines = Math.floor((footY - y - 16 * u) / (26 * u * 1.4));
  if (lines > 0) {
    const sub = fitText(ctx, d.subtitle, { size: 26 * u, min: 20 * u, weight: 400, family: BODY, maxW, maxLines: Math.min(3, lines), lh: 1.4 });
    drawFit(ctx, sub, pad, y, "#374151");
  }
  if ((d.cta || "").trim()) {
    const cta = fitText(ctx, d.cta, { size: 36 * u, min: 22 * u, maxW: maxW * 0.62, maxLines: 1, upper: true });
    drawFit(ctx, cta, pad, footY, C.cyanDark);
  }
  // Bilgiler sağ panelin altında
  if (rows.length) {
    const boxH = rows.length * 70 * u + 24 * u;
    const bx = split + 10 * u, bw = W - bx;
    ctx.fillStyle = "rgba(243,245,248,0.94)";
    ctx.fillRect(bx, H - boxH, bw, boxH);
    announceRows(ctx, rows, bx + 36 * u, H - boxH + 12 * u, bw - 72 * u, u);
  }
  if (d.handle) smallText(ctx, d.handle, split - pad, footY + 10 * u, u, C.navy, "right", 26);
}

// ---------- Yeni üye: takım kartı (dikey camgöbeği şerit + isim plakası) ----------

function memberPhoto(ctx, assets, rect, crop, info, u) {
  if (assets.photo) { drawPhoto(ctx, assets.photo, rect, crop, info); return; }
  ctx.fillStyle = C.black2;
  ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
  drawGrid(ctx, rect.x, rect.y, rect.w, rect.h, 120 * u, u, 1.4);
  // siluet
  ctx.save();
  ctx.beginPath(); ctx.rect(rect.x, rect.y, rect.w, rect.h); ctx.clip();
  const cx = rect.x + rect.w / 2, r = Math.min(rect.w, rect.h) * 0.17;
  ctx.fillStyle = "rgba(6,193,233,0.22)";
  ctx.beginPath(); ctx.arc(cx, rect.y + rect.h * 0.36, r, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(cx, rect.y + rect.h * 0.36 + r * 3.1, r * 2, r * 1.8, 0, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

/** Görev etiketi: eğik camgöbeği kutu; yüksekliğini döndürür */
function roleChip(ctx, text, x, y, maxW, u) {
  if (!(text || "").trim()) return 0;
  const fit = fitText(ctx, text, { size: 40 * u, min: 24 * u, maxW: maxW - 70 * u, maxLines: 1, upper: true });
  ctx.font = fit.font;
  const w = ctx.measureText(fit.lines[0]).width + 60 * u, h = 68 * u, t = 18 * u;
  ctx.fillStyle = C.cyan;
  ctx.beginPath();
  ctx.moveTo(x + t, y); ctx.lineTo(x + w + t, y); ctx.lineTo(x + w, y + h); ctx.lineTo(x, y + h);
  ctx.closePath(); ctx.fill();
  drawFit(ctx, fit, x + 36 * u, y + (h - fit.size) / 2, C.navy);
  return h;
}

/** İsim plakası: beyaz, sağ kenarı eğik */
function namePlate(ctx, fit, x, y, w, h, u) {
  ctx.fillStyle = C.white;
  ctx.beginPath();
  ctx.moveTo(x, y); ctx.lineTo(x + w, y); ctx.lineTo(x + w - 46 * u, y + h); ctx.lineTo(x, y + h);
  ctx.closePath(); ctx.fill();
  drawFit(ctx, fit, x + 44 * u, y + (h - fit.height) / 2 + 2 * u, C.navy);
}

function drawMember(ctx, W, H, d, assets, crop, info, safe, slide) {
  const landscape = W / H > 1.4;
  const u = landscape ? (H / 627) * 0.62 : Math.min(W, H) / 1080;
  ctx.fillStyle = C.black;
  ctx.fillRect(0, 0, W, H);
  drawGrid(ctx, 0, 0, W, H, 120 * u, u);
  const foot = [d.university, d.year].filter((v) => (v || "").trim()).join("  ·  ");
  const badge = d.badge || "Yeni üye";

  if (landscape) {
    const split = W * 0.44, bar = 14 * u;
    memberPhoto(ctx, assets, { x: 0, y: 0, w: split, h: H }, crop, info, u);
    ctx.fillStyle = C.cyan;
    ctx.fillRect(split, 0, bar, H);
    const x = split + bar + 56 * u, maxW = W - x - 56 * u;
    drawContained(ctx, assets.logo, x, 48 * u, 280 * u, 56 * u, "left");
    let y = 170 * u;
    const big = fitText(ctx, badge, { size: 120 * u, min: 50 * u, maxW, maxLines: 1, upper: true, style: "italic" });
    drawFit(ctx, big, x, y, C.cyan); y += big.height + 30 * u;
    const name = fitText(ctx, d.memberName, { size: 80 * u, min: 36 * u, maxW: maxW - 80 * u, maxLines: 2, upper: true });
    const ph = Math.max(130 * u, name.height + 50 * u);
    namePlate(ctx, name, split + bar, y, W - split - bar - 40 * u, ph, u);
    y += ph + 24 * u;
    y += roleChip(ctx, d.role, x, y, maxW, u) + 28 * u;
    const line = fitText(ctx, d.subtitle, { size: 32 * u, min: 22 * u, weight: 400, family: BODY, maxW, maxLines: 2, lh: 1.4 });
    drawFit(ctx, line, x, y, C.g300);
    // Son slaytta sağ alta bitiş bayrağı gelir: alt yazılar biraz yukarıda durur
    const footY = H - (slide.total > 1 && slide.index >= slide.total - 1 ? 92 : 70) * u;
    if (foot) smallText(ctx, foot, x, footY, u, C.silver, "left", 26);
    if (d.handle) smallText(ctx, d.handle, W - 56 * u, footY, u, C.white, "right", 26);
  } else {
    const bar = 150 * u, gutter = 50 * u;
    const x = bar + gutter, maxW = W - x - 60 * u;
    ctx.fillStyle = C.cyan;
    ctx.fillRect(0, 0, bar, H);
    // Şeritte aşağıdan yukarı dev yazı
    const vLen = H - safe.top - safe.bottom - 220 * u;
    const big = fitText(ctx, badge, { size: 128 * u, min: 60 * u, maxW: vLen, maxLines: 1, upper: true, style: "italic" });
    ctx.save();
    ctx.translate(bar / 2, H / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.font = big.font;
    ctx.fillStyle = C.navy;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(big.lines[0], 0, 4 * u);
    ctx.restore();

    const top = safe.top + 56 * u;
    drawContained(ctx, assets.logo, x, top, 300 * u, 62 * u, "left");
    if (d.handle) smallText(ctx, d.handle, W - 60 * u, top + 16 * u, u, C.white, "right", 28);

    // Aşağıdan yukarı: alt bilgi, söz, görev, isim
    const footY = H - safe.bottom - 90 * u;
    if (foot) smallText(ctx, foot, x, footY, u, C.silver, "left", 26);
    const line = fitText(ctx, d.subtitle, { size: 34 * u, min: 24 * u, weight: 400, family: BODY, maxW, maxLines: 3, lh: 1.4 });
    let y = footY - 34 * u - line.height;
    drawFit(ctx, line, x, y, C.g300);
    const hasRole = !!(d.role || "").trim();
    if (hasRole) { y -= 68 * u + 28 * u; roleChip(ctx, d.role, x, y, maxW, u); }
    const name = fitText(ctx, d.memberName, { size: 96 * u, min: 42 * u, maxW: maxW - 80 * u, maxLines: 2, upper: true });
    const plateH = Math.max(140 * u, name.height + 56 * u);
    y -= plateH + 26 * u;

    const photoTop = top + 62 * u + 44 * u;
    const rect = { x, y: photoTop, w: maxW, h: y + 56 * u - photoTop };
    ctx.strokeStyle = C.cyan;
    ctx.lineWidth = 4 * u;
    ctx.strokeRect(rect.x + 18 * u, rect.y - 18 * u, rect.w, rect.h);
    memberPhoto(ctx, assets, rect, crop, info, u);
    namePlate(ctx, name, bar, y, W - bar - 34 * u, plateH, u);
  }

  if (slide.kind === "inner") progressBar(ctx, W, H, u, slide);
  else if (startFlag) drawChecker(ctx, 0, H - 42 * u, 168 * u, 42 * u, 14 * u);
}

// ---------- Yaka kartı (8×11 cm, 300 dpi: 945×1299 px) ----------

export const MM = 300 / 25.4; // 1 mm kaç px
export const BADGE_TYPES = {
  "Danışman": { bg: C.navy, fg: C.white },
  "Kaptan": { bg: "#e11d2e", fg: C.white },
  "Birim sorumlusu": { bg: "#16a34a", fg: C.white },
  "Üye": { bg: "#facc15", fg: C.navy },
};
export const BADGE_UNITS = ["Elektrik & Yazılım", "Mekanik", "Organizasyon"];
/** Kartta görünen birim satırı: "Mekanik Birimi" */
export const unitLabel = (u) => (u ? `${u} Birimi` : "");

function drawQr(ctx, text, x, y, size) {
  qrcode.stringToBytes = (s) => Array.from(new TextEncoder().encode(s)); // Türkçe karakterler için UTF-8
  const qr = qrcode(0, "M");
  qr.addData(text);
  try { qr.make(); } catch { return; } // metin çok uzunsa QR çizilmez
  const n = qr.getModuleCount();
  ctx.fillStyle = C.white;
  ctx.fillRect(x, y, size, size);
  const cell = size / (n + 4); // 2 modül sessiz alan
  ctx.fillStyle = C.black;
  for (let r = 0; r < n; r++)
    for (let c = 0; c < n; c++)
      if (qr.isDark(r, c)) ctx.fillRect(x + (c + 2) * cell, y + (r + 2) * cell, cell + 0.4, cell + 0.4);
}

function drawBadge(ctx, W, H, d, assets, crop, info, bleed) {
  const type = BADGE_TYPES[d.type] || BADGE_TYPES["Üye"];
  const pad = 6 * MM;
  const full = { x: -bleed, y: -bleed, w: W + 2 * bleed, h: H + 2 * bleed };
  ctx.fillStyle = C.white;
  ctx.fillRect(full.x, full.y, full.w, full.h);

  // Lacivert başlık: üst 14 mm askı deliği için boş
  const headL = 37 * MM, headR = 31 * MM;
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(full.x, full.y); ctx.lineTo(W + bleed, full.y); ctx.lineTo(W + bleed, headR); ctx.lineTo(full.x, headL);
  ctx.closePath();
  ctx.fillStyle = C.navy;
  ctx.fill();
  ctx.clip();
  drawGrid(ctx, full.x, full.y, full.w, headL + bleed, 120, 1);
  ctx.restore();
  ctx.strokeStyle = C.cyan;
  ctx.lineWidth = 1.4 * MM;
  ctx.beginPath(); ctx.moveTo(full.x, headL); ctx.lineTo(W + bleed, headR); ctx.stroke();
  drawContained(ctx, assets.logo, pad, 15 * MM, W - pad * 2, 11 * MM);

  // Alt tür bandı (QR varsa bandın sağında durur, fotoğrafa yer kalır)
  const qrText = (d.qr || "").trim();
  const bandH = (qrText ? 22 : 17) * MM;
  const bandY = H - bandH;
  ctx.fillStyle = type.bg;
  ctx.fillRect(full.x, bandY, full.w, H + bleed - bandY);
  const qrSize = qrText ? 18 * MM : 0;
  // Harf aralığı ölçüme de katılır; yoksa uzun yazı (Birim sorumlusu) QR'ın altına taşar
  ctx.letterSpacing = "8px";
  const band = fitText(ctx, d.type, { size: 96, min: 30, maxW: W - pad * 2 - (qrSize ? qrSize + 5 * MM : 0), maxLines: 1, upper: true });
  drawFit(ctx, band, qrSize ? pad : W / 2, bandY + (bandH - band.size) / 2, type.fg, qrSize ? "left" : "center");
  ctx.letterSpacing = "0px";
  if (qrText) drawQr(ctx, qrText, W - pad - qrSize, bandY + (bandH - qrSize) / 2, qrSize);

  // İçerik: aşağıdan yukarı yerleşir
  const maxW = W - pad * 2;
  const hasPhoto = !!assets.photo;
  const event = fitText(ctx, d.event, { size: 36, min: 24, weight: 600, maxW, maxLines: 2, lh: 1.1, upper: true });
  const footH = event.height;
  const footY = bandY - 3.5 * MM - footH;
  if (footH) drawFit(ctx, event, W / 2, footY, C.g500, "center");

  const name = fitText(ctx, d.name || "Ad Soyad", { size: hasPhoto ? 92 : 150, min: 56, maxW, maxLines: 2, lh: 0.92, upper: true });
  const role = fitText(ctx, unitLabel(d.role), { size: hasPhoto ? 36 : 46, min: 26, weight: 600, family: BODY, maxW, maxLines: 2, lh: 1.25 });
  const textH = name.height + (role.height ? 14 + role.height : 0);
  const textBottom = footH ? footY - 3 * MM : bandY - 4 * MM;
  const top = headL + 3 * MM;
  let y;
  if (hasPhoto) {
    y = textBottom - textH;
    const photoTop = 28 * MM; // logonun hemen altından başlık üzerine biner
    const ph = Math.max(160, y - 3.5 * MM - photoTop);
    const pw = Math.min(maxW, ph * 0.84);
    const rect = { x: (W - pw) / 2, y: photoTop, w: pw, h: ph };
    ctx.fillStyle = C.cyan;
    ctx.fillRect(rect.x + 14, rect.y + 14, rect.w, rect.h);
    ctx.fillStyle = C.white;
    ctx.fillRect(rect.x - 10, rect.y - 10, rect.w + 20, rect.h + 20);
    drawPhoto(ctx, assets.photo, rect, crop, info);
  } else {
    y = top + Math.max(0, (textBottom - top - textH) / 2);
  }
  drawFit(ctx, name, W / 2, y, C.navy, "center");
  if (role.height) drawFit(ctx, role, W / 2, y + name.height + 14, "#0284a8", "center");
}

/** Yalnızca önizlemede: kesim çizgisi ve askı deliği (çıktıya dahil edilmez) */
export function drawBadgeGuides(ctx, scale, bleed, W, H) {
  ctx.save();
  ctx.setTransform(scale, 0, 0, scale, bleed * scale, bleed * scale);
  ctx.setLineDash([14, 10]);
  ctx.lineWidth = 3;
  ctx.strokeStyle = "rgba(255,255,255,0.75)";
  ctx.beginPath();
  ctx.roundRect(W / 2 - 7.5 * MM, 4.5 * MM, 15 * MM, 3.5 * MM, 1.75 * MM);
  ctx.stroke();
  if (bleed) { ctx.strokeStyle = "#ff2d6f"; ctx.strokeRect(0, 0, W, H); }
  ctx.restore();
}

// ---------- Kaydırmalı gönderi: ara slayt ve kapanış ----------

/** Ara slayt: fotoğraf odaklı, marka öğeleri küçük */
function drawInner(ctx, W, H, d, assets, crop, info, safe, slide) {
  const u = Math.min(W, H) / 1080;
  const pad = 56 * u;
  const full = { x: 0, y: 0, w: W, h: H };
  ctx.fillStyle = C.black;
  ctx.fillRect(0, 0, W, H);
  if (assets.photo) drawPhoto(ctx, assets.photo, full, crop, info);
  else photoPlaceholder(ctx, full, u);

  // Üstte hafif gölge: küçük logo ve sayaç okunsun
  let g = ctx.createLinearGradient(0, 0, 0, safe.top + 200 * u);
  g.addColorStop(0, "rgba(12,12,14,0.55)");
  g.addColorStop(1, "rgba(12,12,14,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, safe.top + 200 * u);

  const topY = safe.top + pad;
  drawContained(ctx, assets.logo, pad, topY, 220 * u, 46 * u, "left");
  // Sayaç: 02 / 06
  ctx.save();
  ctx.textBaseline = "top";
  ctx.textAlign = "right";
  ctx.font = font(600, 30 * u);
  ctx.letterSpacing = `${4 * u}px`;
  const total = ` / ${String(slide.total).padStart(2, "0")}`;
  ctx.fillStyle = "rgba(255,255,255,0.75)";
  ctx.fillText(total, W - pad, topY + 8 * u);
  const tw = ctx.measureText(total).width;
  ctx.font = font(800, 30 * u);
  ctx.fillStyle = C.cyan;
  ctx.fillText(String(slide.index + 1).padStart(2, "0"), W - pad - tw, topY + 8 * u);
  ctx.restore();

  // İsteğe bağlı kısa açıklama
  const cap = (d.caption || "").trim();
  if (cap) {
    const maxW = W - pad * 2 - 30 * u;
    const fit = fitText(ctx, cap, { size: 60 * u, min: 36 * u, maxW, maxLines: 2, lh: 0.98, upper: true });
    const boxH = fit.height + 60 * u;
    const bottom = H - safe.bottom - 14 * u - pad * 0.6;
    g = ctx.createLinearGradient(0, bottom - boxH - 220 * u, 0, H);
    g.addColorStop(0, "rgba(12,12,14,0)");
    g.addColorStop(0.6, "rgba(12,12,14,0.75)");
    g.addColorStop(1, "rgba(12,12,14,0.92)");
    ctx.fillStyle = g;
    ctx.fillRect(0, bottom - boxH - 220 * u, W, H);
    const y = bottom - fit.height - 20 * u;
    ctx.fillStyle = C.cyan;
    ctx.fillRect(pad, y + 4 * u, 8 * u, fit.height - 8 * u);
    drawFit(ctx, fit, pad + 30 * u, y, C.white);
  }

  progressBar(ctx, W, H, u, slide);
}

/** Kapanış slaytı: bulanık kapak fotoğrafı üzerinde logo, mesaj, hesap, sponsorlar */
function drawClosing(ctx, W, H, d, assets, crop, info, safe) {
  const u = Math.min(W, H) / 1080;
  const landscape = W / H > 1.4;
  const pad = 72 * u;
  if (assets.cover) {
    ctx.fillStyle = C.black;
    ctx.fillRect(0, 0, W, H);
    const p = coverPlacement(assets.cover, { x: -40 * u, y: -40 * u, w: W + 80 * u, h: H + 80 * u }, { zoom: 1, x: 0.5, y: 0.5 });
    ctx.save();
    if ("filter" in ctx) {
      ctx.filter = `blur(${28 * u * (ctx.getTransform().a || 1)}px)`;
      ctx.drawImage(assets.cover, p.dx, p.dy, p.dw, p.dh);
    } else {
      // iPhone/Safari canvas bulanıklığını desteklemez: küçültüp büyüterek yumuşat
      const small = document.createElement("canvas");
      small.width = 48;
      small.height = Math.max(1, Math.round((48 * p.dh) / p.dw));
      small.getContext("2d").drawImage(assets.cover, 0, 0, small.width, small.height);
      ctx.drawImage(small, p.dx, p.dy, p.dw, p.dh);
    }
    ctx.restore();
    ctx.fillStyle = "rgba(12,22,42,0.86)";
    ctx.fillRect(0, 0, W, H);
    drawGrid(ctx, 0, 0, W, H, 120 * u, u);
  } else navyBackground(ctx, W, H, u);
  drawSpeedTrail(ctx, -60 * u, H * 0.12, W * 0.5, 220 * u, C.cyan, 8, 0.08);

  const maxW = W - pad * 2.4;
  const logoW = Math.min(W * 0.62, (landscape ? 420 : 640) * u);
  const logoH = logoW / (assets.logo?.ratio || 3.25);
  const title = fitText(ctx, d.closingTitle, { size: (landscape ? 92 : 118) * u, min: 50 * u, maxW, maxLines: 2, lh: 0.94, upper: true });
  const sub = fitText(ctx, d.closingSubtitle, { size: 34 * u, min: 24 * u, weight: 400, family: BODY, maxW: Math.min(maxW, 820 * u), maxLines: 3, lh: 1.4 });
  const handleH = d.handle ? 46 * u : 0;

  const list = d.showSponsors ? assets.sponsorList || [] : [];
  const cols = landscape ? Math.min(5, list.length) : Math.min(3, list.length);
  const rows = cols ? Math.ceil(list.length / cols) : 0;
  const gap = 16 * u;
  const plateW = cols ? Math.min(250 * u, (maxW - gap * (cols - 1)) / cols) : 0;
  const plateH = plateW * 0.42;
  const sponsorsH = rows ? 30 * u * 1.1 + 26 * u + rows * plateH + (rows - 1) * gap : 0;

  const gaps = [50, title.height ? 40 : 0, sub.height ? 26 : 0, handleH ? 40 : 0, sponsorsH ? 70 : 0].map((x) => x * u);
  const total = logoH + gaps.reduce((a, b) => a + b, 0) + title.height + sub.height + handleH + sponsorsH - gaps[0];
  const top = safe.top + pad;
  const bottom = H - safe.bottom - pad - 14 * u;
  let y = top + Math.max(0, (bottom - top - total) / 2);

  drawContained(ctx, assets.logo, (W - logoW) / 2, y, logoW, logoH);
  y += logoH + gaps[1];
  drawFit(ctx, title, W / 2, y, C.white, "center"); y += title.height + gaps[2];
  drawFit(ctx, sub, W / 2, y, C.g300, "center"); y += sub.height + gaps[3];
  if (d.handle) {
    ctx.save();
    ctx.font = font(800, 44 * u);
    ctx.letterSpacing = `${3 * u}px`;
    ctx.fillStyle = C.cyan;
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    ctx.fillText(up(d.handle), W / 2, y);
    ctx.restore();
    y += handleH;
  }
  if (rows) {
    y += gaps[4];
    drawEyebrow(ctx, "Sponsorlarımız", W / 2, y, u, "center", C.silver);
    y += 30 * u * 1.1 + 26 * u;
    list.forEach((a, i) => {
      const r = Math.floor(i / cols);
      const inRow = Math.min(cols, list.length - r * cols);
      const rowW = inRow * plateW + (inRow - 1) * gap;
      const x = (W - rowW) / 2 + (i % cols) * (plateW + gap);
      const py = y + r * (plateH + gap);
      ctx.fillStyle = C.white;
      roundRect(ctx, x, py, plateW, plateH, 10 * u);
      ctx.fill();
      drawContained(ctx, a, x + plateW * 0.12, py + plateH * 0.2, plateW * 0.76, plateH * 0.6);
    });
  }
  bottomStrip(ctx, W, H, u, "right");
}

// ---------- Düz yazı ----------

export const TITLE_SIZE = 108, TITLE_MIN = 40, TITLE_MAX = 180;
const TEXT_MAX = 46, TEXT_MIN = 30, TEXT_LH = 1.45, TEXT_MAX_PAGES = 10;

/** Yazı şablonunun yerleşimi: başlık, gövde alanı ve logonun yeri */
function textLayout(ctx, W, H, title, safe, titleSize = TITLE_SIZE) {
  const landscape = W / H > 1.4;
  const u = Math.min(W, H) / 1080;
  const pad = (landscape ? 80 : 72) * u;
  const top = safe.top + pad;
  const bottom = H - safe.bottom - pad * 0.7;
  if (landscape) {
    const colW = W * 0.36 - pad;
    const fit = fitText(ctx, title, { size: titleSize * u, min: titleSize * u * 0.5, maxW: colW, maxLines: 6, lh: 0.96, upper: true });
    const x = W * 0.42;
    return { u, pad, landscape, title: fit, titleY: top + 66 * u, body: { x, y: top + 56 * u, w: W - x - pad, h: bottom - top - 56 * u }, logo: { x: pad, y: bottom - 150 * u, w: 280 * u, h: 100 * u } };
  }
  const fit = fitText(ctx, title, { size: titleSize * u, min: titleSize * u * 0.5, maxW: W - pad * 2, maxLines: 6, lh: 0.96, upper: true });
  const titleY = top + 56 * u;
  const bodyY = titleY + fit.height + (fit.height ? 100 : 0) * u;
  const logoY = bottom - 140 * u;
  return { u, pad, landscape, title: fit, titleY, body: { x: pad, y: bodyY, w: W - pad * 2, h: logoY - 36 * u - bodyY }, logo: { x: (W - 270 * u) / 2, y: logoY, w: 270 * u, h: 90 * u } };
}

/** Gövde metnini verilen punto ile satırlara böler; y: satırın alan içindeki konumu */
function bodyLines(ctx, text, size, maxW) {
  ctx.font = font(400, size, BODY);
  const lines = [];
  let y = 0, gap = false;
  for (const para of String(text).split("\n")) {
    if (!para.trim()) { gap = lines.length > 0; continue; }
    if (gap) { y += size * 0.75; gap = false; }
    for (const l of wrapLines(ctx, para.trim(), maxW)) { lines.push({ l, y }); y += size * TEXT_LH; }
  }
  return { lines, height: y };
}

/** En büyük sığan punto; hiçbiri sığmazsa null */
function fitBody(ctx, text, box, u, min) {
  for (let size = TEXT_MAX * u; size >= min * u - 0.01; size -= u) {
    const r = bodyLines(ctx, text, size, box.w);
    if (r.height <= box.h) return { ...r, size };
  }
  return null;
}

/** Metni cümle sınırlarından (gerekirse kelimeden) yaklaşık eşit n parçaya böler */
function splitText(text, n) {
  const units = [];
  text.split("\n").forEach((para, pi) => {
    const sentences = para.match(/[^.!?…]+[.!?…]*["”')]*\s*|[.!?…]+\s*/g) || [""];
    sentences.forEach((s, si) => {
      const parts = s.length > 260 ? s.match(/.{1,120}(\s|$)|\S+\s*/g) : [s];
      parts.forEach((p, k) => units.push({ t: p.trim(), sep: si === 0 && k === 0 && pi > 0 ? "\n" : " " }));
    });
  });
  const target = units.reduce((a, x) => a + x.t.length, 0) / n;
  const pages = [];
  let cur = "", done = 0;
  for (const { t, sep } of units) {
    const goal = target * (pages.length + 1);
    if (cur.trim() && pages.length < n - 1 && done + t.length / 2 > goal) { pages.push(cur.trim()); cur = ""; }
    cur += (cur ? sep : "") + t;
    done += t.length;
  }
  pages.push(cur.trim());
  return pages.filter(Boolean);
}

/**
 * Metni slaytlara böler. Aynı bölünme bütün formatlarda okunur puntoda sığmalı.
 * "---" satırı yazılırsa oradan elle bölünür.
 * @param sizes [{ w, h, safe }]
 */
export function paginateText(title, body, sizes, titleSize) {
  const ctx = document.createElement("canvas").getContext("2d");
  const boxes = sizes.map((s) => textLayout(ctx, s.w, s.h, title, s.safe || { top: 0, bottom: 0 }, titleSize));
  const fits = (t) => boxes.every((b) => fitBody(ctx, t, b.body, b.u, TEXT_MIN));
  const pages = [];
  for (const chunk of String(body || "").split(/^\s*---\s*$/m).map((s) => s.trim()).filter(Boolean)) {
    let n = 1, parts = [chunk];
    while (!parts.every(fits) && n < TEXT_MAX_PAGES) parts = splitText(chunk, ++n);
    pages.push(...parts);
  }
  return pages.length ? pages : [""];
}

/** Başlığın bütün formatlarda tek satıra sığdığı en büyük punto */
export function oneLineTitleSize(title, sizes) {
  const ctx = document.createElement("canvas").getContext("2d");
  const t = up(String(title).replace(/\s+/g, " ").trim());
  ctx.font = font(800, 100);
  const per100 = ctx.measureText(t).width;
  if (!per100) return TITLE_SIZE;
  const max = sizes.map((s) => {
    const L = textLayout(ctx, s.w, s.h, "", s.safe || { top: 0, bottom: 0 });
    const maxW = L.landscape ? s.w * 0.36 - L.pad : s.w - L.pad * 2;
    ctx.font = font(800, 100);
    return (100 * maxW) / per100 / L.u;
  });
  return Math.max(TITLE_MIN, Math.min(TITLE_MAX, Math.floor(Math.min(...max) * 0.99)));
}

function textBackground(ctx, W, H, u) {
  const g = ctx.createLinearGradient(0, 0, W, H);
  g.addColorStop(0, "#152a4e");
  g.addColorStop(0.55, C.navy);
  g.addColorStop(1, C.black);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  drawGrid(ctx, 0, 0, W, H, 120 * u, u);
  // Sağ üstte ve sol altta camgöbeği ışık
  for (const [x, y, a] of [[W, 0, 0.22], [0, H, 0.12]]) {
    const r = ctx.createRadialGradient(x, y, 0, x, y, Math.max(W, H) * 0.55);
    r.addColorStop(0, `rgba(6,193,233,${a})`);
    r.addColorStop(1, "rgba(6,193,233,0)");
    ctx.fillStyle = r;
    ctx.fillRect(0, 0, W, H);
  }
}

function drawText(ctx, W, H, d, assets, safe, slide) {
  const L = textLayout(ctx, W, H, d.title, safe, d.titleSize);
  const { u, pad } = L;
  textBackground(ctx, W, H, u);
  const top = safe.top + pad * 0.7;
  // Köşede hız çizgileri
  drawSpeedTrail(ctx, W - 330 * u, safe.top + 18 * u, 300 * u, 26 * u, C.cyan, 8, 0.7);

  if (slide.total > 1) {
    ctx.save();
    ctx.textBaseline = "top";
    ctx.textAlign = "left";
    ctx.font = font(800, 32 * u);
    ctx.fillStyle = C.cyan;
    const n = String(slide.index + 1).padStart(2, "0");
    ctx.fillText(n, pad, top);
    const nw = ctx.measureText(n).width;
    ctx.font = font(600, 32 * u);
    ctx.fillStyle = "rgba(255,255,255,0.6)";
    ctx.fillText(` / ${String(slide.total).padStart(2, "0")}`, pad + nw, top);
    ctx.restore();
  }

  drawFit(ctx, L.title, pad, L.titleY, C.white);
  if (L.title.height) {
    const y = L.titleY + L.title.height + 30 * u;
    ctx.fillStyle = C.cyan;
    ctx.beginPath();
    ctx.moveTo(pad + 8 * u, y);
    ctx.lineTo(pad + 160 * u, y);
    ctx.lineTo(pad + 152 * u, y + 12 * u);
    ctx.lineTo(pad, y + 12 * u);
    ctx.fill();
  }

  const text = d.pageText || "";
  let fit = fitBody(ctx, text, L.body, u, TEXT_MIN) || fitBody(ctx, text, L.body, u, 14);
  if (!fit) fit = { ...bodyLines(ctx, text, 14 * u, L.body.w), size: 14 * u };
  ctx.save();
  ctx.font = font(400, fit.size, BODY);
  ctx.fillStyle = "#eef2f8";
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  for (const { l, y } of fit.lines) ctx.fillText(l, L.body.x, L.body.y + y);
  ctx.restore();

  const { x, y, w, h } = L.logo;
  drawContained(ctx, assets.logo, x, y, w, h, L.landscape ? "left" : "center");
  if (d.handle) smallText(ctx, d.handle, L.landscape ? x : W / 2, y + h + 14 * u, u, C.silver, L.landscape ? "left" : "center", 24);

  if (startFlag) drawChecker(ctx, 0, H - 42 * u, 168 * u, 42 * u, 14 * u);
  if (slide.index > 0) progressBar(ctx, W, H, u, slide);
}

const DRAW = { event: drawEvent, sponsor: drawSponsor, special: drawSpecial, announce: drawAnnounce };

/**
 * Bir formatı çizer.
 * @returns info — fotoğraf alanı bilgisi (sürükleme için)
 */
export function renderFormat(ctx, fmt, templateId, data, assets, crop, scale, slide = { kind: "cover", index: 0, total: 1 }) {
  const { w: W, h: H } = fmt;
  const info = {};
  startFlag = slide.total > 1 && slide.index === 0;
  const bleed = fmt.bleed || 0;
  ctx.setTransform(scale, 0, 0, scale, bleed * scale, bleed * scale);
  ctx.clearRect(-bleed, -bleed, W + 2 * bleed, H + 2 * bleed);
  ctx.imageSmoothingQuality = "high";
  const safe = fmt.safe || { top: 0, bottom: 0 };
  if (templateId === "text" && slide.kind !== "closing") drawText(ctx, W, H, data, assets, safe, slide);
  else if (templateId === "badge") drawBadge(ctx, W, H, data, assets, crop, info, bleed);
  else if (templateId === "member" && slide.kind !== "closing") drawMember(ctx, W, H, data, assets, crop, info, safe, slide);
  else if (slide.kind === "inner") drawInner(ctx, W, H, data, assets, crop, info, safe, slide);
  else if (slide.kind === "closing") drawClosing(ctx, W, H, data, assets, crop, info, safe);
  else if (W / H > 1.4 && templateId === "announce") drawAnnounceLandscape(ctx, W, H, data, assets, crop, info);
  else if (W / H > 1.4) drawLandscape(ctx, W, H, data, assets, crop, info, templateId);
  else DRAW[templateId](ctx, W, H, data, assets, crop, info, fmt.safe || { top: 0, bottom: 0 });
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  return info;
}
