<p align="center">
  <img alt="Eğime göre renklenmiş patika rotası ve yükseklik profili" src="docs/images/desktop-tr.webp" width="900">
</p>

<h1 align="center">gpxsketch</h1>

<p align="center">
  <b>Çiz, gönder, koş.</b><br>
  Rotanı tarayıcıda çiz, yokuşları önceden gör, saatine at.
</p>

<p align="center">
  <a href="https://github.com/bahattincinic/gpxsketch/actions/workflows/deploy.yml"><img alt="Build" src="https://github.com/bahattincinic/gpxsketch/actions/workflows/deploy.yml/badge.svg"></a>
  <img alt="TypeScript 7" src="https://img.shields.io/badge/TypeScript-7-3178c6">
  <img alt="React 19" src="https://img.shields.io/badge/React-19-61dafb">
  <img alt="MapLibre 6" src="https://img.shields.io/badge/MapLibre-6-295daa">
  <img alt="Biome" src="https://img.shields.io/badge/lint-Biome-60a5fa">
  <img alt="English and Turkish" src="https://img.shields.io/badge/languages-EN%20%C2%B7%20TR-10191b">
  <a href="LICENSE"><img alt="MIT" src="https://img.shields.io/badge/license-MIT-5fe3a1"></a>
</p>

<p align="center">
  <b><a href="https://bahattincinic.github.io/gpxsketch/">Uygulamayı aç</a></b> · <a href="README.md">English</a>
</p>

<p align="center">
  <img alt="Önerilen üç 10 km tur" src="docs/images/phone-loops-tr.webp" width="200">
  <img alt="Haritada ve profilde coach notlarıyla rota" src="docs/images/phone-map-tr.webp" width="200">
  <img alt="Tahmini süreleriyle coach notları" src="docs/images/phone-notes-tr.webp" width="200">
  <img alt="Polar saat için adımlar" src="docs/images/phone-send-tr.webp" width="200">
</p>

Bilgisayarda plan yapan bir coach ve rotayı telefonda açan ekibi için yapıldı. Üyelik, API key ve backend
yok: çıktısı GitHub Pages'te duran statik bir klasör.

|              |                                                                         |
| ------------ | ----------------------------------------------------------------------- |
| Sporlar      | Koşu · Patika · Yol · Gravel · MTB · Açık su yüzme                      |
| Saatler      | Garmin · Polar · GPX alan her saat ([docs/watches.md](docs/watches.md)) |
| Mimari       | [docs/architecture.md](docs/architecture.md)                            |
| Yol haritası | [docs/roadmap.md](docs/roadmap.md)                                      |

---

## Neler yapıyor

### "Bana 10 km çiz"

Başlangıcı ve mesafeyi seç, tırmanışı ve tahmini süresiyle üç tur gelsin. Çıkmaz kollar kesilir, çoğunlukla
kendini tekrar eden rotalar elenir.

### Dokunarak çiz

Her dokunuş rotayı, spora uygun profille gerçek yol ve patikalara oturtarak uzatır. Noktayı sürükle, çizgiyi
çekip şekillendir, başa dön, aynı yoldan dön, ters çevir, geri al. Yüzme ve yol dışı bölümler serbest çizilir.

### Yokuşları gör

Rota ve profil aynı eğim renklerini kullanır. Profilde parmağını gezdir, haritada o nokta yansın.

<p align="center">
  <img alt="Aynı rota 3D arazide, gündüz temasıyla" src="docs/images/terrain-day.webp" width="900">
</p>

Eş yükselti çizgileri, arazi gölgesi, patikalar ve 3D arazi; bu uygulama için çizilmiş gece ve gündüz temalarıyla.

### Eforu önceden bil

Düz yoldaki temponu gir, süreyi eğim eğim hesaplasın: koşuda yokuşun enerji maliyetinden, bisiklette sabit
güçten. Tırmanışlar uzunluk, kazanım ve eğimiyle listelenir, rotaya yakın çeşmeler tek dokunuşla bulunur.

### Coach notları

"Tempoya geç", "jel al": rotada bir noktaya iğnelenir, sporcunun oraya varacağı tahmini süreyle listelenir.

### Dosya değil, link gönder

Rotanın tamamı, notlarla birlikte linkin içindedir. Coach linki sohbete yapıştırır, sporcu ne çizildiyse aynen onu görür,
sunucuda hiçbir şey saklanmaz.

### İnternetsiz çalışır

Rotayı **Rotalarım**'a kaydet, haritasını indir. Çizgi, profil, notlar ve çevresindeki harita sinyal yokken de açılır. Yeni rota çizmek, tur önerisi ve arama yine internet ister.

Tarayıcıdan uygulama olarak kurulur: iPhone'da Safari'de Paylaş → Ana Ekrana Ekle, Chrome'da kur düğmesi. Windows'ta kurulu gpxsketch `.gpx` dosyalarını doğrudan açabilir.

### Saate at

Garmin ve Polar için adım adım GPX aktarımı. Polar uzun rotaları modele göre 500 veya 1500 noktaya sıkıştırır;
gpxsketch bunu virajları koruyarak önceden yapar.

---

## Hızlı başlangıç

Node 24 veya üstü gerekir.

```bash
npm install
npm run dev        # yerel sunucu
npm run check      # Biome, TypeScript, birim testleri
npm run build      # dist/ içine statik site
npm run test:e2e   # dist/ üzerinde tarayıcı testleri, dış servisler taklit edilir
```

## Yayınlama ve sürüm çıkarma

`main` dalına her push lint, tip kontrolü ve testlerden geçer, derlenir ve GitHub Pages'te yayınlanır. PR'lar da
aynı kontrollerden geçer. Fork'ta bir kez **Settings → Pages → Source** ayarını **GitHub Actions** yap.

```bash
npm version minor            # ya da patch / major: sürümü artırır, commit ve tag atar
git push --follow-tags       # tag, notlar ve sitenin zip'iyle GitHub release'i oluşturur
```

## Kullandığı servisler

Harita [OpenFreeMap](https://openfreemap.org), rota [BRouter](https://brouter.de) ve
[Valhalla](https://valhalla.openstreetmap.de), yükseklik
[Terrain Tiles](https://registry.opendata.aws/terrain-tiles/), arama [Photon](https://photon.komoot.io), su noktaları
[Overpass](https://overpass-api.de).
Hepsi ücretsizdir ve kesintisizlik garantisi vermez. Koyduğun noktalar ve aradığın yerler bu servislere gider,
kayıtlı taslağın tarayıcında kalır.

Harita verisi © OpenStreetMap katkıcıları.

## Lisans

[MIT](LICENSE)
