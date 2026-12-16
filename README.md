# PAU Racing · Sosyal Medya Stüdyosu

Takım fotoğraflarını markalı şablonlara yerleştirip yüksek çözünürlüklü paylaşım görselleri üretir.
Web sitesi değildir; tarayıcıda çalışan küçük bir araçtır. Fotoğraflar hiçbir yere yüklenmez, her şey bilgisayarda kalır.

## Çalıştırma

**`PAU-Racing-Studyo.html` dosyasına çift tıklayın.** Kurulum gerekmez, internet gerekmez; tek dosya her şeyi içerir ve başka bilgisayarlara da kopyalanabilir. (`baslat.bat` aynı dosyayı açar.)

**İnternetten:** https://uurkulce.github.io/pau-racing-studio/

Kaynak dosyalar `src/` içindedir. Kök dizindeki `index.html` ve `PAU-Racing-Studyo.html` üretilen dosyalardır: elle düzenlemeyin. Kodu değiştirdikten sonra `npm run build` çalıştırıp ikisini de commit edin, yoksa site eski kalır.

### Geliştirme (kodu değiştirecekseniz)

```
npm install      # yalnızca ilk sefer
npm run dev      # canlı geliştirme sunucusu (http://localhost:5173)
npm run build    # index.html ve PAU-Racing-Studyo.html dosyalarını yeniden üretir
```

## Çıktılar (hepsi 2x PNG)

| Format | Taban | İnen dosya |
|---|---|---|
| Instagram Post (4:5) | 1080×1350 | 2160×2700 |
| Instagram Story (9:16) | 1080×1920 | 2160×3840 |
| LinkedIn Post | 1200×1200 (kare, varsayılan) · 1200×1500 · 1200×627 | 2x |

Story şablonunda üstte ~200 px, altta ~250 px Instagram arayüzü için boş bırakılır.

## Şablonlar

- **Etkinlik** — tam ekran fotoğraf, başlık, alt metin, tarih, konum
- **Sponsor** — fotoğraf + sponsor logosu plakası (5 sponsor hazır, yeni logo yüklenebilir)
- **Duyuru** — açık zemin, eğik "DUYURU" bandı, tarih / saat / yer satırları, alt çağrı metni; fotoğraf isteğe bağlı
- **Yeni üye** — takım kartı: dikey şerit, portre, isim plakası, birim; birden fazla fotoğrafta her fotoğraf ayrı bir üye kartı
- **Yaka kartı** — PVC kart 8×11 cm: tek tek PNG (300 dpi, 945×1299) ya da gerçek ölçülü PDF; isteğe bağlı 3 mm taşma, QR, toplu isim listesi (her satır `Ad Soyad; Görev; Tür`)
- **Özel gün** — çerçeveli fotoğraf (isteğe bağlı), büyük tarih, mesaj; hazır günler listesi

## Kaydırmalı gönderi (birden fazla fotoğraf)

Birden fazla fotoğraf yükleyince slaytlar oluşur (en fazla 19 fotoğraf + kapanış):

1. **Kapak** — ilk fotoğraf, seçili şablonun metinleriyle
2. **Ara slaytlar** — diğer fotoğraflar; fotoğraf odaklı, küçük logo, sayaç, isteğe bağlı kısa açıklama
3. **Kapanış** — logo, mesaj, hesap adı, sponsor logoları (kapatılabilir)

Sol listeden sıra değiştirilir (▲▼) ya da fotoğraf silinir. "Hepsini indir" ZIP'inde her platform için numaralı ayrı klasör olur.

## Dosyalar

- `src/render.js` — şablon çizimleri (renkler en üstte `C` içinde)
- `src/main.js` — arayüz, şablon alanları, sponsor listesi, hazır günler
- `src/assets/` — logolar ve sponsor logoları (web sitesi taslağından kopyalandı)

Yeni sponsor kalıcı eklemek için logoyu `src/assets/sponsors/` içine koyup `src/main.js` içinde import edip `SPONSORS` listesine ekleyin, sonra `npm run build` çalıştırın.
