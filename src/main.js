import "@fontsource/barlow-condensed/600.css";
import "@fontsource/barlow-condensed/800.css";
import "@fontsource/barlow-condensed/800-italic.css";
import "@fontsource/inter/400.css";
import "@fontsource/inter/600.css";
import "./style.css";
import { zipSync } from "fflate";
import { renderFormat, paginateText, oneLineTitleSize, TITLE_SIZE, TITLE_MIN, TITLE_MAX, clampCrop, drawBadgeGuides, BADGE_TYPES, BADGE_UNITS, MM } from "./render.js";
import { makePdf, withDpi } from "./print.js";
import logoUrl from "./assets/logo/pau-logo-koyu-zemin.png";
import logoLightUrl from "./assets/logo/pau-logo-acik-zemin.png";
import solidworksSvg from "./assets/sponsors/solidworks.svg?raw";
import ansysSvg from "./assets/sponsors/ansys.svg?raw";
import altiumSvg from "./assets/sponsors/altium.svg?raw";
import rapidharnessSvg from "./assets/sponsors/rapidharness.svg?raw";
import sparkefiSvg from "./assets/sponsors/sparkefi.svg?raw";

// ---------- Sabitler ----------

const today = new Date().toLocaleDateString("tr-TR", { day: "numeric", month: "long", year: "numeric" });

const SPONSORS = [
  { id: "solidworks", name: "SOLIDWORKS", svg: solidworksSvg },
  { id: "ansys", name: "Ansys", svg: ansysSvg },
  { id: "altium", name: "Altium", svg: altiumSvg },
  { id: "rapidharness", name: "RapidHarness", svg: rapidharnessSvg },
  { id: "sparkefi", name: "SparkEFI", svg: sparkefiSvg },
];

const TEXT_PRESETS = [
  { name: "Biz kimiz?", title: "Biz kimiz?", body: "PAU Racing FSAE, Pamukkale Üniversitesi öğrencileri tarafından 2025 yılı Şubat ayında kurulan ve Formula Student Türkiye 2027’de Kocaeli Körfez Pistinde gerçekleşecek organizasyonda Combustion Vehicle - CV (İçten Yanmalı) kategorisinde yarışmayı hedefleyen bir mühendislik takımıyız.\n\nFarklı mühendislik disiplinlerinden oluşan 25 kişilik bir ekibiz; teorik bilgileri gerçek dünya uygulamalarıyla birleştirerek mühendisliğimizi bir ileri seviyeye taşımaya çalışıyoruz." },
  { name: "Formula Student nedir?", title: "Formula Student nedir?", body: "1981 yılında başlayan ve bugün üniversite öğrencilerine yönelik dünyanın en büyük ve prestijli mühendislik yarışması olan Formula Student; teorik bilgiyi yenilikçi tasarımlara, gerçek dünya mühendisliğine ve yönetim becerilerine dönüştüren küresel bir etkinliktir. Bu yarışmada toplamda 3 adet farklı kategori bulunur.\n\nBunlar: İçten Yanmalı (CV), Elektrikli (EV) ve Otonom (DV) olarak gruplandırılır.\nBu yarışmaya katılmaya hak kazanan takımlar statik (Tasarım, maliyet ve iş planı) ve dinamik (Pist performansı) etaplarından oluşan 1000 puanlık bir denetime tabi tutulur." },
];

const TEMPLATES = {
  event: {
    name: "Etkinlik",
    hint: "Takım buluşması, test günü, ziyaret, yarış",
    fields: [
      { key: "eyebrow", label: "Etiket", def: "Etkinlik" },
      { key: "title", label: "Başlık", type: "area", def: "Takım buluşması" },
      { key: "subtitle", label: "Alt metin", type: "area", def: "Yeni sezon öncesi tüm birimlerle bir araya geldik." },
      { key: "date", label: "Tarih", def: today },
      { key: "location", label: "Konum", def: "Pamukkale Üniversitesi, Denizli" },
    ],
  },
  sponsor: {
    name: "Sponsor",
    hint: "Yeni sponsorluk ya da sponsor teşekkürü",
    fields: [
      { key: "sponsor", label: "Sponsor", type: "sponsor" },
      { key: "eyebrow", label: "Etiket", def: "Yeni sponsorumuz" },
      { key: "title", label: "Başlık", type: "area", def: "SOLIDWORKS artık yanımızda" },
      { key: "subtitle", label: "Alt metin", type: "area", def: "Mekanik tasarım sürecimizdeki desteği için teşekkür ederiz." },
    ],
  },
  announce: {
    name: "Duyuru",
    hint: "Üye alımı, toplantı, etkinlik çağrısı (fotoğraf isteğe bağlı)",
    fields: [
      { key: "badge", label: "Bant yazısı", def: "Duyuru" },
      { key: "title", label: "Başlık", type: "area", def: "Yeni üye alımı başlıyor" },
      { key: "subtitle", label: "Alt metin", type: "area", def: "Mekanik, elektrik-yazılım ve organizasyon birimlerinde yerini al." },
      { key: "date", label: "Tarih (boşsa gizlenir)", def: "" },
      { key: "time", label: "Saat (boşsa gizlenir)", def: "" },
      { key: "location", label: "Yer (boşsa gizlenir)", def: "Mühendislik Fakültesi, Denizli" },
      { key: "cta", label: "Alt çağrı metni", def: "Başvurular açık" },
    ],
  },
  text: {
    name: "Düz yazı",
    hint: "Biz kimiz, bilgi paylaşımı (uzun metin slaytlara bölünür)",
    fields: [
      { key: "textPreset", label: "Hazır metin", type: "textPreset" },
    ],
  },
  member: {
    name: "Yeni üye",
    hint: "Takıma katılanları tanıtma (her fotoğraf bir üye)",
    fields: [
      { key: "badge", label: "Şerit yazısı", def: "Yeni üye" },
      { key: "memberName", label: "Ad Soyad", def: "Ad Soyad" },
      { key: "role", label: "Birim / görev", def: "Elektrik & Yazılım Birimi" },
      { key: "subtitle", label: "Kısa söz", type: "area", def: "Aramıza hoş geldin!" },
      { key: "university", label: "Üniversite / bölüm (isteğe bağlı)", def: "Pamukkale Üniversitesi" },
      { key: "year", label: "Yıl (isteğe bağlı)", def: "2026" },
    ],
  },
  badge: {
    name: "Yaka kartı",
    hint: "Etkinlikler için PVC kart, 8×11 cm (baskı)",
    fields: [
      { key: "name", label: "Ad Soyad", def: "Ad Soyad" },
      { key: "type", label: "Kart türü (alt bant)", type: "badgeType", def: "Üye" },
      { key: "role", label: "Birim / görev", type: "badgeUnit", def: "Elektrik & Yazılım" },
      { key: "event", label: "Etkinlik adı (isteğe bağlı)", def: "Pamukkale Üniversitesi" },
      { key: "qr", label: "QR kod bağlantısı (boşsa QR yok)", def: "" },
      { key: "list", label: "Toplu kart: her satıra bir kişi", type: "area", rows: 4, def: "", placeholder: "Ad Soyad; Birim; Tür\nAyşe Yılmaz; Mekanik; Üye\nAli Kaya; ; Danışman" },
    ],
  },
  special: {
    name: "Özel gün",
    hint: "Bayramlar, anma günleri, kutlamalar",
    fields: [
      { key: "preset", label: "Hazır gün", type: "preset" },
      { key: "eyebrow", label: "Etiket", def: "" },
      { key: "date", label: "Büyük tarih", def: "29 Ekim" },
      { key: "title", label: "Başlık", type: "area", def: "Cumhuriyet Bayramı" },
      { key: "subtitle", label: "Mesaj", type: "area", def: "Cumhuriyetimizin 103. yılı kutlu olsun!" },
    ],
  },
};

const PRESETS = [
  { name: "29 Ekim Cumhuriyet Bayramı", date: "29 Ekim", title: "Cumhuriyet Bayramı", subtitle: "Cumhuriyetimizin 103. yılı kutlu olsun!" },
  { name: "10 Kasım", date: "10 Kasım", title: "Saygı ve özlemle anıyoruz", subtitle: "Gazi Mustafa Kemal Atatürk'ü ve silah arkadaşlarını saygı ve rahmetle anıyoruz." },
  { name: "Yeni yıl", date: "2027", title: "Mutlu yıllar", subtitle: "Yeni yılda pistte görüşmek üzere!" },
  { name: "23 Nisan", date: "23 Nisan", title: "Ulusal Egemenlik ve Çocuk Bayramı", subtitle: "Tüm çocukların bayramı kutlu olsun!" },
  { name: "19 Mayıs", date: "19 Mayıs", title: "Atatürk'ü Anma, Gençlik ve Spor Bayramı", subtitle: "Geleceği inşa eden tüm gençlerin bayramı kutlu olsun!" },
  { name: "30 Ağustos", date: "30 Ağustos", title: "Zafer Bayramı", subtitle: "Zafer Bayramımız kutlu olsun!" },
  { name: "Mühendisler günü (5 Aralık)", date: "5 Aralık", title: "Dünya Mühendisler Günü", subtitle: "Tüm mühendislerin ve mühendis adaylarının günü kutlu olsun!" },
];

const LINKEDIN_SIZES = {
  square: { w: 1200, h: 1200, label: "Kare 1200×1200" },
  portrait: { w: 1200, h: 1500, label: "Dikey 1200×1500 (4:5)" },
  landscape: { w: 1200, h: 627, label: "Yatay 1200×627" },
};

const FORMATS = [
  { id: "post", name: "Instagram Post", w: 1080, h: 1350, safe: { top: 0, bottom: 0 } },
  { id: "story", name: "Instagram Story", w: 1080, h: 1920, safe: { top: 200, bottom: 250 } },
  { id: "linkedin", name: "LinkedIn Post", w: 1200, h: 1200, safe: { top: 0, bottom: 0 } },
  { id: "badge", name: "Yaka Kartı 8×11 cm", w: 945, h: 1299, print: true },
];

const BADGE = { wMm: 80, hMm: 110, bleedMm: 3, dpi: 300 };


const EXPORT_SCALE = 2;
const PREVIEW_H = 470;
const MAX_PHOTOS = 19; // Instagram en fazla 20 slayt kabul eder (+ kapanış)

// ---------- Durum ----------

const newCrops = () => Object.fromEntries(FORMATS.map((f) => [f.id, { zoom: 1, x: 0.5, y: 0.5 }]));

const state = {
  template: "event",
  fields: Object.fromEntries(
    Object.entries(TEMPLATES).map(([id, t]) => [id, Object.fromEntries(t.fields.filter((f) => f.def !== undefined).map((f) => [f.key, f.def]))])
  ),
  sponsorId: "solidworks",
  handle: "@pauracingfsaeteam",
  linkedinSize: "square",
  photos: [], // { img, name, caption, crops }
  textPages: [{ title: TEXT_PRESETS[0].title, body: TEXT_PRESETS[0].body, size: TITLE_SIZE }], // düz yazı sayfaları
  bleed: false,
  slide: 0,
  closing: {
    enabled: true,
    title: "Takipte kalın",
    subtitle: "Formula Student Türkiye 2027 yolculuğumuzu birlikte takip edin.",
    sponsors: true,
  },
};

const assets = { logo: null, logoLight: null, sponsors: {} };
const infos = {};
const emptyCrop = { zoom: 1, x: 0.5, y: 0.5 };

// ---------- Görsel yükleme ----------

function svgRatio(text) {
  const vb = text.match(/viewBox\s*=\s*["']\s*([-\d.e]+)[\s,]+([-\d.e]+)[\s,]+([\d.e]+)[\s,]+([\d.e]+)/i);
  if (vb) return +vb[3] / +vb[4];
  const w = text.match(/<svg[^>]*\swidth\s*=\s*["']([\d.]+)/i);
  const h = text.match(/<svg[^>]*\sheight\s*=\s*["']([\d.]+)/i);
  return w && h ? +w[1] / +h[1] : null;
}

// Telefon düzeni (style.css'teki sorguyla aynı olmalı) ve dokunmatik ekran
const NARROW = window.matchMedia("(max-width: 900px), (pointer: coarse) and (max-height: 500px)");
const TOUCH = window.matchMedia("(pointer: coarse)").matches;
const MAX_TOUCH_SIDE = 4096; // telefonda çok büyük fotoğraflar belleği doldurmasın

async function shrinkForPhone(img, type) {
  const k = MAX_TOUCH_SIDE / Math.max(img.naturalWidth, img.naturalHeight);
  if (!TOUCH || k >= 1) return img;
  const c = document.createElement("canvas");
  c.width = Math.round(img.naturalWidth * k);
  c.height = Math.round(img.naturalHeight * k);
  c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
  const blob = await new Promise((res) => c.toBlob(res, type === "image/png" ? "image/png" : "image/jpeg", 0.95));
  c.width = c.height = 0;
  if (!blob) return img;
  URL.revokeObjectURL(img.src);
  return loadImg(URL.createObjectURL(blob));
}

function loadImg(url) {
  return new Promise((res, rej) => {
    const img = new Image();
    img.onload = () => res(img);
    img.onerror = rej;
    img.src = url;
  });
}

async function loadSvg(text) {
  const ratio = svgRatio(text) || 1;
  // Yüksek çözünürlükte keskin çizilsin diye genişlik/yükseklik ver
  const doc = new DOMParser().parseFromString(text, "image/svg+xml");
  const svg = doc.documentElement;
  svg.setAttribute("width", Math.round(2000 * ratio));
  svg.setAttribute("height", 2000);
  if (!svg.getAttribute("viewBox")) svg.setAttribute("preserveAspectRatio", "none");
  const sized = new XMLSerializer().serializeToString(doc);
  const url = URL.createObjectURL(new Blob([sized], { type: "image/svg+xml" }));
  const img = await loadImg(url);
  return { img, ratio };
}

async function loadAssetFile(file) {
  if (file.type === "image/svg+xml" || file.name.toLowerCase().endsWith(".svg")) return loadSvg(await file.text());
  const img = await loadImg(URL.createObjectURL(file));
  return { img, ratio: img.naturalWidth / img.naturalHeight };
}

// ---------- Arayüz yardımcıları ----------

const $ = (s, el = document) => el.querySelector(s);
const h = (tag, attrs = {}, ...kids) => {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else if (k === "class") el.className = v;
    else if (v !== false && v != null) el.setAttribute(k, v === true ? "" : v);
  }
  el.append(...kids.flat().filter((k) => k != null));
  return el;
};

const customSponsors = [];
const allSponsors = () => [...SPONSORS, ...customSponsors];

// ---------- Slaytlar ----------

/** Kapak (1. fotoğraf) + ara slaytlar (diğer fotoğraflar) + kapanış */
const isBadge = () => state.template === "badge";
const isText = () => state.template === "text";
const activeFormats = () => FORMATS.filter((f) => !!f.print === isBadge());

/** 1. kişi alanlardan, sonrakiler toplu listeden ("Ad; Birim; Tür") */
const trNorm = (s) => (s || "").trim().toLocaleLowerCase("tr-TR");
/** "Mekanik Birimi", "elektrik", "yazılım", "E&Y" gibi yazımları birime eşler; bilinmeyen birim boş kalır */
function matchUnit(s) {
  const n = trNorm(s).replace(/\s*birimi?$/, "").replace(/\s+/g, " ");
  if (!n) return "";
  if (/elektrik|yazılım|e ?& ?y/.test(n)) return BADGE_UNITS[0];
  return BADGE_UNITS.find((u) => trNorm(u) === n || trNorm(u).startsWith(n)) || "";
}
function matchType(s) {
  const n = trNorm(s);
  if (!n) return "";
  if (n === "sorumlu" || n.startsWith("birim sor")) return "Birim sorumlusu";
  return Object.keys(BADGE_TYPES).find((t) => trNorm(t) === n || trNorm(t).startsWith(n)) || "";
}
function badgePeople() {
  const f = state.fields.badge;
  const extra = (f.list || "").split("\n").filter((l) => l.trim()).map((l) => {
    const parts = l.split(/[;\t]/).map((x) => (x || "").trim());
    let [name, role, type] = parts;
    // "Ad; Tür" yazıldıysa (birimsiz) ikinci alan türdür
    if (parts.length === 2 && !matchUnit(role) && matchType(role)) { type = role; role = ""; }
    return { name, role: matchUnit(role), type: matchType(type) || f.type };
  });
  // Ad alanı boş ya da örnek halde bırakıldıysa yalnızca liste basılır
  const first = !extra.length || (f.name.trim() && f.name !== "Ad Soyad") ? [{ name: f.name, role: f.role, type: f.type }] : [];
  return [...first, ...extra];
}

function slides() {
  const n = state.photos.length;
  if (isBadge()) {
    const people = badgePeople();
    return people.map((person, i) => ({ kind: "badge", person, photo: i < n ? i : -1, label: person.name || `Kart ${i + 1}`, index: i, total: people.length }));
  }
  const list = isText()
    ? state.textPages.map((page, i) => ({ kind: "text", page, photo: -1, label: String(i + 1) }))
    : [{ kind: "cover", photo: n ? 0 : -1, label: "Kapak" }];
  if (!isText()) for (let i = 1; i < n; i++) list.push({ kind: "inner", photo: i, label: String(i + 1) });
  if ((isText() ? list.length : n) >= 2 && state.closing.enabled) list.push({ kind: "closing", photo: -1, label: "Kapanış" });
  list.forEach((s, i) => { s.index = i; s.total = list.length; });
  return list;
}

function currentSlide() {
  const list = slides();
  state.slide = Math.min(state.slide, list.length - 1);
  return list[state.slide];
}

function slideData(slide) {
  const d = { ...state.fields[state.template], handle: state.handle };
  if (slide.kind === "badge") Object.assign(d, slide.person);
  if (state.template === "sponsor") {
    d.sponsorId = state.sponsorId;
    d.sponsorName = allSponsors().find((s) => s.id === state.sponsorId)?.name;
  }
  if (slide.kind === "text") Object.assign(d, { title: slide.page.title, pageText: slide.page.body, titleSize: slide.page.size });
  if (slide.kind === "inner") {
    const p = state.photos[slide.photo];
    d.caption = p.caption;
    if (state.template === "member") Object.assign(d, { memberName: p.memberName || "Ad Soyad", role: p.memberRole });
  }
  if (slide.kind === "closing") Object.assign(d, { closingTitle: state.closing.title, closingSubtitle: state.closing.subtitle, showSponsors: state.closing.sponsors });
  return d;
}

function slideAssets(slide) {
  return {
    ...assets,
    photo: slide.photo >= 0 ? state.photos[slide.photo].img : null,
    cover: isText() ? null : state.photos[0]?.img || null,
    sponsorList: allSponsors().map((s) => assets.sponsors[s.id]).filter(Boolean),
  };
}

const slideCrop = (slide, fid) => (slide.photo >= 0 ? state.photos[slide.photo].crops[fid] : emptyCrop);

// ---------- Panel ----------

function buildTemplateTabs() {
  const wrap = $("#templates");
  wrap.innerHTML = "";
  for (const [id, t] of Object.entries(TEMPLATES)) {
    wrap.append(
      h("button", { class: "tpl" + (state.template === id ? " active" : ""), onclick: () => { state.template = id; state.slide = 0; buildTemplateTabs(); buildFields(); buildPhotoList(); buildSlideTabs(); schedule(); } },
        h("strong", {}, t.name), h("span", {}, t.hint))
    );
  }
}

function textField(label, value, onInput, area = false, placeholder = "") {
  const input = area ? h("textarea", { rows: 2, placeholder }) : h("input", { type: "text", placeholder });
  input.value = value ?? "";
  input.addEventListener("input", () => { onInput(input.value); schedule(); });
  return h("label", { class: "field" }, h("span", {}, label), input);
}

function checkField(label, checked, onChange) {
  const input = h("input", { type: "checkbox" });
  input.checked = checked;
  input.addEventListener("change", () => { onChange(input.checked); });
  return h("label", { class: "check" }, input, h("span", {}, label));
}

function buildFields() {
  const wrap = $("#fields");
  wrap.innerHTML = "";
  const vals = state.fields[state.template];
  // Yazı şablonunda fotoğraf bölümü yoktur
  for (const el of [$("#photo-title"), $("#drop"), $("#photo-count"), $("#photo-list")]) el.hidden = isText();
  $("#text-title").textContent = isText() ? "2 · Metin" : "3 · Metinler";
  for (const f of TEMPLATES[state.template].fields) {
    if (f.type === "textPreset") {
      const sel = h("select", { onchange: (e) => {
        const p = TEXT_PRESETS[+e.target.value]; if (!e.target.value || !p) return;
        if (state.textPages.length > 1 && !confirm("Mevcut sayfalar silinip hazır metin yüklensin mi?")) { e.target.value = ""; return; }
        const page = { title: p.title, body: p.body, size: TITLE_SIZE };
        state.textPages = [page];
        splitPage(page);
        state.slide = 0; buildFields(); buildSlideTabs(); schedule();
      } }, h("option", { value: "" }, "Seçin…"), TEXT_PRESETS.map((p, i) => h("option", { value: i }, p.name)));
      wrap.append(h("label", { class: "field" }, h("span", {}, f.label), sel));
      continue;
    }
    if (f.type === "sponsor") { wrap.append(buildSponsorPicker()); continue; }
    if (f.type === "badgeType") {
      const sel = h("select", { onchange: (e) => {
        vals[f.key] = e.target.value;
        // Birim sorumlusu ve üyede birim boş kalmasın
        if (!vals.role && !["Danışman", "Kaptan"].includes(vals.type)) vals.role = BADGE_UNITS[0];
        buildFields(); buildSlideTabs(); schedule();
      } }, Object.keys(BADGE_TYPES).map((t) => h("option", { value: t, selected: vals[f.key] === t }, t)));
      wrap.append(h("label", { class: "field" }, h("span", {}, f.label), sel));
      continue;
    }
    if (f.type === "badgeUnit") {
      const optional = ["Danışman", "Kaptan"].includes(vals.type);
      const opts = [...(optional ? [["", "Birim yok"]] : []), ...BADGE_UNITS.map((u) => [u, u])];
      const sel = h("select", { onchange: (e) => { vals[f.key] = e.target.value; buildSlideTabs(); schedule(); } },
        opts.map(([v, t]) => h("option", { value: v, selected: (vals[f.key] || "") === v }, t)));
      wrap.append(h("label", { class: "field" }, h("span", {}, f.label + (optional ? " (isteğe bağlı)" : "")), sel));
      continue;
    }
    if (isBadge()) {
      const input = f.type === "area" ? h("textarea", { rows: f.rows || 2, placeholder: f.placeholder || "" }) : h("input", { type: "text" });
      input.value = vals[f.key] ?? "";
      input.addEventListener("input", () => { vals[f.key] = input.value; buildSlideTabs(); schedule(); });
      wrap.append(h("label", { class: "field" }, h("span", {}, f.label), input));
      continue;
    }
    if (f.type === "preset") {
      const sel = h("select", { onchange: (e) => {
        const p = PRESETS[+e.target.value]; if (!p) return;
        Object.assign(vals, { date: p.date, title: p.title, subtitle: p.subtitle });
        buildFields(); schedule();
      } }, h("option", { value: "" }, "Seçin…"), PRESETS.map((p, i) => h("option", { value: i }, p.name)));
      wrap.append(h("label", { class: "field" }, h("span", {}, f.label), sel));
      continue;
    }
    wrap.append(textField(f.label, vals[f.key], (v) => (vals[f.key] = v), f.type === "area"));
  }
  if (isBadge()) {
    wrap.append(checkField("Baskı için 3 mm taşma payı ekle", state.bleed, (v) => { state.bleed = v; schedule(); }));
    wrap.append(h("p", { class: "hint" }, "Üstteki 14 mm askı deliği için boş bırakılır. Fotoğraflar sırayla kartlara eşleşir: 1. fotoğraf 1. karta."));
  } else {
    if (isText()) wrap.append(
      h("div", { id: "text-pages", class: "fields" }),
      h("button", { type: "button", class: "btn add-page", onclick: () => addPage(state.textPages.length - 1) }, "+ Sayfa ekle"));
    wrap.append(textField("Hesap adı (boş bırakılabilir)", state.handle, (v) => (state.handle = v)));
  }
  if (isText()) syncPageCards();
  buildClosing();
}

function buildClosing() {
  const wrap = $("#closing");
  wrap.innerHTML = "";
  const show = isText() ? state.textPages.length >= 2 : state.photos.length >= 2 && !isBadge();
  wrap.hidden = !show;
  $("#closing-title").hidden = !show;
  $("#closing-title").textContent = `${isText() ? 3 : 4} · Kapanış slaytı`;
  if (!show) return;
  const c = state.closing;
  wrap.append(checkField("Kapanış slaytı ekle", c.enabled, (v) => { c.enabled = v; buildClosing(); buildSlideTabs(); schedule(); }));
  if (!c.enabled) return;
  wrap.append(
    textField("Kapanış başlığı", c.title, (v) => (c.title = v), true),
    textField("Kapanış metni", c.subtitle, (v) => (c.subtitle = v), true),
    checkField("Sponsor logolarını göster", c.sponsors, (v) => { c.sponsors = v; schedule(); })
  );
}

function buildSponsorPicker() {
  const grid = h("div", { class: "sponsor-grid" });
  for (const s of allSponsors()) {
    const a = assets.sponsors[s.id];
    grid.append(
      h("button", { class: "sp" + (state.sponsorId === s.id ? " active" : ""), title: s.name, onclick: () => { state.sponsorId = s.id; buildFields(); schedule(); } },
        a ? h("img", { src: a.img.src, alt: s.name }) : h("span", {}, s.name))
    );
  }
  const file = h("input", { type: "file", accept: "image/png,image/svg+xml,image/jpeg,image/webp", hidden: true, onchange: async (e) => {
    const f = e.target.files[0]; if (!f) return;
    const id = "custom-" + Date.now();
    assets.sponsors[id] = await loadAssetFile(f);
    customSponsors.push({ id, name: f.name.replace(/\.[^.]+$/, "") });
    state.sponsorId = id;
    buildFields(); schedule();
  } });
  grid.append(h("button", { class: "sp add", onclick: () => file.click() }, h("span", {}, "+ Logo yükle"), file));
  return h("div", { class: "field" }, h("span", {}, "Sponsor logosu (şeffaf PNG / SVG önerilir)"), grid);
}

// ---------- Düz yazı sayfaları ----------

const textSizes = () => FORMATS.filter((f) => !f.print).map(fmtSize);
const splitParts = (page) => paginateText(page.title, page.body, textSizes(), page.size);

/** Sığmayan sayfayı böler; yeni sayfalar aynı başlık ve boyutla başlar */
function splitPage(page) {
  const i = state.textPages.indexOf(page);
  if (i < 0) return false;
  const parts = splitParts(page);
  if (parts.length < 2) return false;
  page.body = parts[0];
  state.textPages.splice(i + 1, 0, ...parts.slice(1).map((body) => ({ title: page.title, body, size: page.size })));
  return true;
}

function pagesChanged() {
  syncPageCards();
  buildClosing();
  buildSlideTabs();
  schedule();
}

function addPage(after) {
  const from = state.textPages[after];
  state.textPages.splice(after + 1, 0, { title: from?.title || "", body: "", size: from?.size || TITLE_SIZE });
  state.slide = after + 1;
  pagesChanged();
  const el = state.textPages[after + 1].el;
  if (el) { showView("edit"); el.scrollIntoView({ block: "nearest" }); el.querySelector("textarea.page-body").focus({ preventScroll: true }); }
}

function pageCard(page) {
  const select = () => {
    const i = state.textPages.indexOf(page);
    if (state.slide !== i) { state.slide = i; buildSlideTabs(); schedule(); }
  };
  const move = (dir) => {
    const i = state.textPages.indexOf(page), j = i + dir;
    if (j < 0 || j >= state.textPages.length) return;
    [state.textPages[i], state.textPages[j]] = [state.textPages[j], state.textPages[i]];
    state.slide = j;
    pagesChanged();
  };
  const remove = () => {
    if (state.textPages.length < 2 || (page.body.trim() && !confirm("Bu sayfa silinsin mi?"))) return;
    state.textPages.splice(state.textPages.indexOf(page), 1);
    state.slide = Math.min(state.slide, state.textPages.length - 1);
    pagesChanged();
  };

  const title = h("textarea", { class: "page-title", rows: 1 });
  const size = h("input", { type: "range", class: "zoom", min: TITLE_MIN, max: TITLE_MAX, step: 1 });
  const sizeText = h("b", {});
  const body = h("textarea", { class: "page-body", rows: 7 });
  const warn = h("div", { class: "warn" }, "Metin bu sayfaya sığmıyor. ",
    h("button", { type: "button", class: "btn small", onclick: () => { if (splitPage(page)) pagesChanged(); } }, "Sayfalara böl"));

  const setSize = (v) => { page.size = v; page.refresh(); select(); schedule(); };
  title.addEventListener("input", () => { page.title = title.value; schedule(); });
  size.addEventListener("input", () => setSize(+size.value));
  body.addEventListener("input", () => { page.body = body.value; page.refresh(); schedule(); });
  // Kutudan çıkınca taşan metin kendiliğinden yeni sayfalara bölünür
  body.addEventListener("change", () => setTimeout(() => { if (splitPage(page)) pagesChanged(); }, 200));

  const up = h("button", { type: "button", title: "Öne al", onclick: () => move(-1) }, "▲");
  const down = h("button", { type: "button", title: "Geri al", onclick: () => move(1) }, "▼");
  const del = h("button", { type: "button", title: "Sayfayı sil", onclick: remove }, "✕");
  const name = h("strong", {});
  const el = h("div", { class: "page-card" },
    h("div", { class: "page-head" }, name, h("div", { class: "photo-actions page-actions" }, up, down, del)),
    h("label", { class: "field" }, h("span", {}, "Başlık"), title),
    h("label", { class: "field" }, h("span", {}, "Başlık boyutu: ", sizeText), size),
    h("button", { type: "button", class: "btn small", onclick: () => {
      page.title = page.title.replace(/\s+/g, " ").trim();
      title.value = page.title;
      setSize(oneLineTitleSize(page.title, textSizes()));
    } }, "Tek satıra sığdır"),
    h("label", { class: "field" }, h("span", {}, "Metin (boş satır yeni paragraf)"), body),
    warn);
  el.addEventListener("focusin", select);

  page.el = el;
  page.refresh = () => {
    if (title.value !== page.title) title.value = page.title;
    if (body.value !== page.body) body.value = page.body;
    size.value = page.size;
    sizeText.textContent = `${page.size} pt`;
    warn.hidden = splitParts(page).length < 2;
    const i = state.textPages.indexOf(page);
    name.textContent = `${i + 1}. sayfa`;
    up.disabled = i === 0;
    down.disabled = i === state.textPages.length - 1;
    del.disabled = state.textPages.length < 2;
    el.classList.toggle("active", i === state.slide);
  };
  return el;
}

/** Sayfa kutularını duruma eşitler; var olanları yeniden kurmaz (yazarken odak kaybolmasın) */
function syncPageCards() {
  const wrap = $("#text-pages");
  if (!wrap) return;
  const els = state.textPages.map((p) => p.el || pageCard(p));
  for (const child of [...wrap.children]) if (!els.includes(child)) child.remove();
  els.forEach((el, i) => { if (wrap.children[i] !== el) wrap.insertBefore(el, wrap.children[i] || null); });
  state.textPages.forEach((p) => p.refresh());
}

// ---------- Fotoğraflar ----------

async function addPhotos(files) {
  const list = [...(files || [])].filter((f) => f.type.startsWith("image/"));
  for (const file of list) {
    if (state.photos.length >= MAX_PHOTOS) break;
    const img = await shrinkForPhone(await loadImg(URL.createObjectURL(file)), file.type);
    state.photos.push({ img, name: file.name, caption: "", crops: newCrops() });
  }
  if (list.length) state.slide = state.photos.length === list.length ? 0 : state.slide;
  photosChanged();
}

function photosChanged() {
  buildPhotoList();
  buildClosing();
  buildSlideTabs();
  schedule();
}

function movePhoto(i, dir) {
  const j = i + dir;
  if (j < 0 || j >= state.photos.length) return;
  [state.photos[i], state.photos[j]] = [state.photos[j], state.photos[i]];
  state.slide = j;
  photosChanged();
}

function buildPhotoList() {
  const wrap = $("#photo-list");
  wrap.innerHTML = "";
  $("#drop").classList.toggle("compact", state.photos.length > 0);
  state.photos.forEach((p, i) => {
    const small = Math.min(p.img.naturalWidth, p.img.naturalHeight) < 1080;
    const caption = h("input", { type: "text", placeholder: i === 0 ? "Kapak: metinler aşağıda" : "Kısa açıklama (isteğe bağlı)", disabled: i === 0 });
    caption.value = p.caption;
    caption.addEventListener("input", () => { p.caption = caption.value; schedule(); });
    caption.addEventListener("focus", () => { state.slide = i; buildSlideTabs(); schedule(); });
    let inputs = isBadge() ? [h("span", { class: "photo-name" }, `${i + 1}. kartın fotoğrafı`)] : [caption];
    if (state.template === "member" && i > 0) {
      inputs = [["memberName", "Ad Soyad"], ["memberRole", "Birim / görev"]].map(([key, placeholder]) => {
        const el = h("input", { type: "text", placeholder });
        el.value = p[key] || "";
        el.addEventListener("input", () => { p[key] = el.value; schedule(); });
        el.addEventListener("focus", () => { state.slide = i; buildSlideTabs(); schedule(); });
        return el;
      });
    }
    wrap.append(
      h("div", { class: "photo-item" + (state.slide === i ? " active" : "") },
        h("button", { class: "thumb", title: "Bu slaytı göster", onclick: () => { state.slide = i; buildPhotoList(); buildSlideTabs(); schedule(); } },
          h("img", { src: p.img.src, alt: "" }),
          h("b", {}, i === 0 && !isBadge() ? "Kapak" : String(i + 1))),
        h("div", { class: "photo-meta" },
          h("span", { class: "photo-name", title: p.name }, small ? "⚠ " : "", `${p.img.naturalWidth}×${p.img.naturalHeight}`, small ? " · küçük, bulanık çıkabilir" : ""),
          inputs),
        h("div", { class: "photo-actions" },
          h("button", { title: "Öne al", disabled: i === 0, onclick: () => movePhoto(i, -1) }, "▲"),
          h("button", { title: "Geri al", disabled: i === state.photos.length - 1, onclick: () => movePhoto(i, 1) }, "▼"),
          h("button", { title: "Kaldır", onclick: () => { state.photos.splice(i, 1); photosChanged(); } }, "✕")))
    );
  });
  $("#photo-count").textContent = state.photos.length > 1 && !isBadge()
    ? `${state.photos.length} fotoğraf · ${state.template === "member" ? "her fotoğraf bir üye kartı olur" : "ilk fotoğraf kapak olur, diğerleri ara slayt"}`
    : "";
}

function setupDrop() {
  const drop = $("#drop");
  const input = $("#photo-input");
  drop.addEventListener("click", () => input.click());
  input.addEventListener("change", () => { addPhotos(input.files); input.value = ""; });
  // Pencerenin herhangi bir yerine bırakılabilir
  window.addEventListener("dragover", (e) => { e.preventDefault(); drop.classList.add("over"); });
  window.addEventListener("dragleave", (e) => { if (!e.relatedTarget) drop.classList.remove("over"); });
  window.addEventListener("drop", (e) => { e.preventDefault(); drop.classList.remove("over"); addPhotos(e.dataTransfer.files); });
}

// ---------- Slayt seçici ----------

function buildSlideTabs() {
  const list = slides();
  const wrap = $("#slides");
  wrap.innerHTML = "";
  wrap.hidden = list.length < 2 && !isText();
  if (wrap.hidden) return;
  wrap.append(h("span", { class: "slides-label" }, isBadge() ? `${list.length} yaka kartı` : list.length < 2 ? "Tek sayfa" : `Kaydırmalı gönderi · ${list.length} slayt`));
  for (const s of list) {
    wrap.append(h("button", { class: "slide-tab" + (s.index === state.slide ? " active" : ""), onclick: () => { state.slide = s.index; buildSlideTabs(); buildPhotoList(); syncPageCards(); schedule(); } },
      s.photo >= 0 ? h("img", { src: state.photos[s.photo].img.src, alt: "" }) : null,
      h("span", {}, s.label)));
  }
  if (isText()) {
    wrap.append(h("button", { class: "slide-tab add", title: "Yeni sayfa ekle", onclick: () => addPage(Math.min(state.slide, state.textPages.length - 1)) }, h("span", {}, "+")));
    state.textPages.forEach((p, i) => p.el?.classList.toggle("active", i === state.slide));
  }
}

// ---------- Önizleme kartları ----------

function fmtSize(f) {
  if (f.print) return { ...f, bleed: state.bleed ? BADGE.bleedMm * MM : 0 };
  if (f.id !== "linkedin") return f;
  const s = LINKEDIN_SIZES[state.linkedinSize];
  return { ...f, w: s.w, h: s.h };
}

const cards = {};

function buildPreviews() {
  const wrap = $("#previews");
  for (const f0 of FORMATS) {
    const canvas = h("canvas", { class: "preview" });
    const zoom = h("input", { type: "range", class: "zoom", min: 1, max: 3, step: 0.01, value: 1 });
    const sizeLabel = h("span", { class: "size" });
    const dl = h("button", { class: "btn" }, "PNG indir");
    const pdf = f0.print ? h("button", { class: "btn", onclick: async () => downloadBlob(await badgePdf([currentSlide()]), badgeName(currentSlide(), "pdf")) }, "PDF indir") : null;
    const extra = f0.id === "linkedin"
      ? h("select", { class: "li-size", onchange: (e) => {
          state.linkedinSize = e.target.value;
          buildClosing(); buildSlideTabs(); syncPageCards();
          state.photos.forEach((p) => (p.crops.linkedin = { zoom: 1, x: 0.5, y: 0.5 }));
          schedule();
        } }, Object.entries(LINKEDIN_SIZES).map(([k, s]) => h("option", { value: k, selected: k === state.linkedinSize }, s.label)))
      : null;
    const card = h("section", { class: "card" },
      h("header", {}, h("h3", {}, f0.name), sizeLabel, extra),
      h("div", { class: "canvas-wrap" }, canvas),
      h("div", { class: "controls" },
        h("label", { class: "zoom-l" }, h("span", {}, "Yakınlaştır"), zoom),
        h("button", { class: "btn ghost", title: "Fotoğrafın tamamını göster", onclick: () => {
          const s = currentSlide();
          const min = infos[f0.id]?.photo?.minZoom;
          if (s.photo >= 0 && min) state.photos[s.photo].crops[f0.id] = { zoom: min, x: 0.5, y: 0.5 };
          schedule();
        } }, "Sığdır"),
        h("button", { class: "btn ghost", title: "Fotoğraf alanı doldursun", onclick: () => {
          const s = currentSlide();
          if (s.photo >= 0) state.photos[s.photo].crops[f0.id] = { zoom: 1, x: 0.5, y: 0.5 };
          schedule();
        } }, "Sıfırla"),
        dl, pdf)
    );
    wrap.append(card);
    cards[f0.id] = { canvas, zoom, sizeLabel, dl, card };

    zoom.addEventListener("input", () => {
      const s = currentSlide();
      if (s.photo < 0) return;
      const c = slideCrop(s, f0.id);
      c.zoom = +zoom.value;
      clampCrop(c, infos[f0.id]?.photo);
      schedule();
    });
    dl.addEventListener("click", async () => {
      const s = currentSlide();
      if (f0.print) downloadBlob(await badgePng(s), badgeName(s, "png"));
      else downloadBlob(await exportBlob(s, f0.id), fileName(s, f0.id));
    });

    // Fotoğrafı sürükleyerek konumlandırma
    let drag = null;
    const pointers = new Map(); // parmak konumları (iki parmakla yakınlaştırma için)
    let pinch = 0;
    const spread = () => { const [a, b] = [...pointers.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
    const zoomBy = (factor) => {
      const c = slideCrop(currentSlide(), f0.id);
      c.zoom = Math.min(3, Math.max(infos[f0.id]?.photo?.minZoom ?? 1, c.zoom * factor));
      clampCrop(c, infos[f0.id]?.photo);
      schedule();
    };
    canvas.addEventListener("pointerdown", (e) => {
      if (!infos[f0.id]?.photo || currentSlide().photo < 0) return;
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pointers.size === 2) { pinch = spread(); drag = null; }
      else if (pointers.size === 1) drag = { id: e.pointerId, x: e.clientX, y: e.clientY };
      canvas.setPointerCapture(e.pointerId);
      canvas.classList.add("dragging");
    });
    canvas.addEventListener("pointermove", (e) => {
      if (!pointers.has(e.pointerId)) return;
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pointers.size === 2) {
        const d = spread();
        if (pinch > 0 && d > 0) zoomBy(d / pinch);
        pinch = d;
        return;
      }
      if (!drag || drag.id !== e.pointerId) return;
      const f = fmtSize(f0);
      const k = (f.w + 2 * (f.bleed || 0)) / canvas.clientWidth; // css px → taban px
      const info = infos[f0.id].photo;
      const c = slideCrop(currentSlide(), f0.id);
      c.x -= ((e.clientX - drag.x) * k) / info.dw;
      c.y -= ((e.clientY - drag.y) * k) / info.dh;
      clampCrop(c, info);
      drag = { id: e.pointerId, x: e.clientX, y: e.clientY };
      schedule();
    });
    const end = (e) => {
      pointers.delete(e.pointerId);
      pinch = 0;
      const [rest] = pointers; // bir parmak kaldıysa sürüklemeye devam et
      drag = rest ? { id: rest[0], ...rest[1] } : null;
      if (!drag) canvas.classList.remove("dragging");
    };
    canvas.addEventListener("pointerup", end);
    canvas.addEventListener("pointercancel", end);
    canvas.addEventListener("wheel", (e) => {
      if (currentSlide().photo < 0) return;
      e.preventDefault();
      zoomBy(e.deltaY < 0 ? 1.06 : 1 / 1.06);
    }, { passive: false });
  }
}

let timer = 0;
function schedule() {
  if (!timer) timer = setTimeout(() => { timer = 0; renderAll(); }, 16);
}

function renderAll() {
  const slide = currentSlide();
  const data = slideData(slide);
  const a = slideAssets(slide);
  const dpr = window.devicePixelRatio || 1;
  const many = slide.total > 1;
  $("#download-all").textContent = NARROW.matches ? (isBadge() ? "İndir (PDF)" : "İndir (ZIP)") : isBadge()
    ? (many ? `${slide.total} kartı indir (PDF)` : "Kartı indir (PDF)")
    : many ? `Hepsini indir (ZIP · ${slide.total} slayt × 3)` : "Hepsini indir (ZIP)";
  for (const f0 of FORMATS) cards[f0.id].card.hidden = !!f0.print !== isBadge();
  const tip = $(".tip");
  tip.dataset.social ??= tip.textContent;
  for (const f0 of FORMATS) cards[f0.id].card.classList.toggle("no-photo", isText());
  tip.textContent = isText()
    ? "Her sayfanın başlığı ve metni ayrıdır. “+” yeni sayfa ekler. Sığmayan metin, kutudan çıkınca yeni sayfalara bölünür."
    : isBadge()
    ? "Kesik çizgi askı deliğinin yerini gösterir, çıktıya basılmaz. PNG 300 dpi iner; PDF gerçek 8×11 cm ölçüsündedir. Matbaaya PDF gönderin ve “%100 / gerçek boyut” ile bastırın."
    : tip.dataset.social;
  for (const f0 of activeFormats()) {
    const f = fmtSize(f0);
    const { canvas, sizeLabel, zoom, dl } = cards[f0.id];
    const bleed = f.bleed || 0;
    const fullW = f.w + 2 * bleed, fullH = f.h + 2 * bleed;
    let cssH = fullW / fullH > 1.4 ? PREVIEW_H * 0.6 : PREVIEW_H;
    if (NARROW.matches) {
      // Ekrana sığsın; altta/üstte sayfayı kaydıracak yer kalsın
      const maxW = ($("#previews").clientWidth || window.innerWidth - 24) - 26;
      cssH = Math.min(cssH, window.innerHeight * 0.55, (maxW * fullH) / fullW);
    }
    const cssW = Math.round((cssH * fullW) / fullH);
    canvas.style.width = cssW + "px";
    canvas.style.height = cssH + "px";
    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(cssH * dpr);
    const crop = slideCrop(slide, f0.id);
    canvas.classList.toggle("draggable", !!a.photo);
    zoom.disabled = !a.photo;
    sizeLabel.textContent = f.print
      ? `${Math.round(fullW)}×${Math.round(fullH)} px · 300 dpi`
      : `${f.w * EXPORT_SCALE}×${f.h * EXPORT_SCALE} px`;
    dl.textContent = many ? `Bu slaytı indir` : "PNG indir";
    infos[f0.id] = renderFormat(canvas.getContext("2d"), f, state.template, data, a, crop, canvas.width / fullW, slide);
    zoom.min = infos[f0.id].photo?.minZoom ?? 1;
    zoom.value = crop.zoom;
    if (f.print) drawBadgeGuides(canvas.getContext("2d"), canvas.width / fullW, bleed, f.w, f.h);
  }
}

// ---------- Dışa aktarma ----------

function exportBlob(slide, id) {
  const f = fmtSize(FORMATS.find((x) => x.id === id));
  const c = document.createElement("canvas");
  c.width = f.w * EXPORT_SCALE;
  c.height = f.h * EXPORT_SCALE;
  renderFormat(c.getContext("2d"), f, state.template, slideData(slide), slideAssets(slide), slideCrop(slide, id), EXPORT_SCALE, slide);
  return new Promise((res) => c.toBlob((b) => { c.width = c.height = 0; res(b); }, "image/png"));
}

const contentName = () => (isText() ? state.textPages[0].title : state.fields[state.template].title || state.fields[state.template].memberName);

function slug(s) {
  const map = { ç: "c", ğ: "g", ı: "i", ö: "o", ş: "s", ü: "u", İ: "i" };
  return (s || "icerik").toLocaleLowerCase("tr-TR").replace(/[çğıöşüİ]/g, (m) => map[m] || m).replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "icerik";
}

const KIND = { cover: "kapak", inner: "foto", text: "yazi", closing: "kapanis" };

function fileName(slide, id, short = false) {
  const f = fmtSize(FORMATS.find((x) => x.id === id));
  const num = String(slide.index + 1).padStart(2, "0");
  const part = slide.total > 1 ? `${num}-${KIND[slide.kind]}` : "";
  if (short) return `${part || id}.png`;
  const d = new Date().toISOString().slice(0, 10);
  return ["pau-racing", slug(contentName()), id, part, `${f.w * EXPORT_SCALE}x${f.h * EXPORT_SCALE}`, d].filter(Boolean).join("_") + ".png";
}

function downloadBlob(blob, name) {
  const a = h("a", { href: URL.createObjectURL(blob), download: name });
  document.body.append(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 60000); // telefonda indirme onayı beklenebilir
}

// ---------- Yaka kartı baskı çıktıları ----------

function badgeCanvas(slide) {
  const f = fmtSize(FORMATS.find((x) => x.print));
  const c = document.createElement("canvas");
  c.width = Math.round(f.w + 2 * f.bleed);
  c.height = Math.round(f.h + 2 * f.bleed);
  renderFormat(c.getContext("2d"), f, "badge", slideData(slide), slideAssets(slide), slideCrop(slide, "badge"), 1, slide);
  return c;
}

const toBlob = (c, type, q) => new Promise((res) => c.toBlob(res, type, q));
const badgePng = async (slide) => {
  const c = badgeCanvas(slide);
  const blob = await toBlob(c, "image/png");
  c.width = c.height = 0;
  return withDpi(blob, BADGE.dpi);
};

async function badgePdf(list) {
  const pages = [];
  for (const s of list) {
    const c = badgeCanvas(s);
    pages.push({ jpeg: new Uint8Array(await (await toBlob(c, "image/jpeg", 0.95)).arrayBuffer()), pxW: c.width, pxH: c.height });
    c.width = c.height = 0;
  }
  return makePdf(pages, { wMm: BADGE.wMm, hMm: BADGE.hMm, bleedMm: state.bleed ? BADGE.bleedMm : 0 });
}

function badgeName(slide, ext) {
  const who = slide ? slug(slide.person.name) : "tumu";
  return `pau-racing_yaka-karti_${who}_8x11cm${state.bleed ? "_3mm-tasma" : ""}.${ext}`;
}

const FOLDER = { post: "instagram-post", story: "instagram-story", linkedin: "linkedin" };

async function downloadAll() {
  const btn = $("#download-all");
  const label = btn.textContent;
  btn.disabled = true;
  btn.textContent = "Hazırlanıyor…";
  try {
    const list = slides();
    if (isBadge()) {
      downloadBlob(await badgePdf(list), badgeName(list.length > 1 ? null : list[0], "pdf"));
      return;
    }
    const files = {};
    for (const f of activeFormats())
      for (const s of list) {
        const name = list.length > 1 ? `${FOLDER[f.id]}/${fileName(s, f.id, true)}` : fileName(s, f.id);
        files[name] = new Uint8Array(await (await exportBlob(s, f.id)).arrayBuffer());
      }
    const zip = zipSync(files, { level: 0 });
    downloadBlob(new Blob([zip], { type: "application/zip" }), `pau-racing_${slug(contentName())}_${new Date().toISOString().slice(0, 10)}.zip`);
  } catch (err) {
    console.error(err);
    alert("İndirme hazırlanamadı, cihazın belleği yetmemiş olabilir. Slaytları tek tek indirmeyi deneyin.");
  } finally {
    btn.disabled = false;
    btn.textContent = label;
  }
}

// ---------- Telefon ----------

function showView(view) {
  if (document.body.dataset.view === view) return;
  document.body.dataset.view = view;
  document.querySelectorAll(".mtabs button").forEach((x) => x.classList.toggle("active", x.dataset.view === view));
  window.scrollTo(0, 0);
  schedule();
}

function setupMobile() {
  for (const t of document.querySelectorAll(".mtabs button")) t.addEventListener("click", () => showView(t.dataset.view));
  if (!TOUCH) return;
  $("#drop strong").textContent = "Fotoğraf eklemek için dokunun";
  $("#drop span").textContent = "galeriden birden fazla seçebilirsiniz";
  $(".tip").textContent = "Fotoğrafı parmağınızla sürükleyin, iki parmakla yakınlaştırıp uzaklaştırın; “Sığdır” tamamını gösterir. Sayfayı kaydırmak için görselin dışından tutun. Birden fazla fotoğraf kaydırmalı gönderi olur.";
  delete $(".tip").dataset.social;
  schedule();
}

// ---------- Başlat ----------

async function init() {
  document.getElementById("open-warning")?.remove();
  document.body.classList.add("ready");
  buildTemplateTabs();
  buildFields();
  setupDrop();
  buildPreviews();
  $("#download-all").addEventListener("click", downloadAll);

  const sample = "AaĞğŞşİıÇçÖöÜü0123";
  await Promise.all([
    document.fonts.load('600 40px "Barlow Condensed"', sample),
    document.fonts.load('800 40px "Barlow Condensed"', sample),
    document.fonts.load('italic 800 40px "Barlow Condensed"', sample),
    document.fonts.load("400 40px Inter", sample),
    document.fonts.load("600 40px Inter", sample),
  ]).catch(() => {});

  const loadLogo = async (url) => { const img = await loadImg(url); return { img, ratio: img.naturalWidth / img.naturalHeight }; };
  assets.logo = await loadLogo(logoUrl);
  assets.logoLight = await loadLogo(logoLightUrl);
  $("#brand-logo").src = assets.logo.img.src;
  await Promise.all(SPONSORS.map(async (s) => { assets.sponsors[s.id] = await loadSvg(s.svg).catch(() => null); }));
  buildFields();
  schedule();
  document.fonts.addEventListener("loadingdone", () => { syncPageCards(); schedule(); });
  window.addEventListener("resize", schedule);
  setupMobile();
}

init();
