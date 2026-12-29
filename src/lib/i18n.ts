import { useSyncExternalStore } from 'react'

const tr = {
  run: 'Koşu',
  trail: 'Patika',
  road: 'Yol',
  gravel: 'Gravel',
  mtb: 'MTB',
  swim: 'Yüzme',
  untitled: 'İsimsiz rota',
  namePh: 'Rotaya isim ver',
  search: 'Yer ara',
  noResults: 'Sonuç yok',
  searchFail: 'Arama şu an yanıt vermiyor',
  emptyTitle: 'Haritaya dokun, çizmeye başla',
  emptyBody: 'Her dokunuş rotayı yol ve patikalara oturtarak uzatır.',
  emptySwim: 'Her dokunuş rotayı suda düz çizgiyle uzatır.',
  open: 'GPX aç',
  distance: 'Mesafe',
  gain: 'Çıkış',
  loss: 'İniş',
  steepest: 'En dik',
  points: 'Nokta',
  undo: 'Geri al',
  redo: 'Yinele',
  snap: 'Yola oturt',
  free: 'Serbest çiz',
  reverse: 'Ters çevir',
  loop: 'Başa dön',
  back: 'Aynı yoldan dön',
  clear: 'Temizle',
  send: 'Saate gönder',
  copy: 'Linki kopyala',
  copied: 'Link kopyalandı',
  more: 'Diğer',
  close: 'Kapat',
  del: 'Noktayı sil',
  layers: 'Gündüz / gece',
  terrain: '3D arazi',
  locate: 'Konumum',
  credits: 'Harita kaynakları',
  noLocation: 'Konum alınamadı. Tarayıcı iznini kontrol et.',
  routing: 'Rota hesaplanıyor',
  failed: 'Bu parçaya yol bulunamadı ya da sunucu yanıt vermedi.',
  retry: 'Tekrar dene',
  straight: 'Düz çizgi yap',
  noProfile: 'Yükseklik verisi alınamadı',
  badLink: 'Bu link bozuk ya da eksik kopyalanmış.',
  badFile: 'Bu dosyada okunabilir bir GPX rotası yok.',
  drop: 'GPX dosyasını bırak',
  watch: 'Saatin hangisi?',
  other: 'Diğer',
  download: 'GPX indir',
  share: 'GPX’i paylaş',
  polarModel: 'Modelin',
  polarNote: 'Polar uzun rotaları bu nokta sayısına sıkıştırır. Virajlar kaybolmasın diye önden biz sadeleştiriyoruz.',
  garminPhone: [
    '“GPX’i paylaş”a dokun ve listeden Garmin Connect’i seç.',
    'Aktivite türünü seçip parkuru kaydet.',
    'Parkur ekranında “Cihaza gönder”e dokun.',
  ],
  garminDesk: [
    'GPX’i indir.',
    'connect.garmin.com’da Antrenman → Parkurlar → İçe Aktar’ı aç ve dosyayı seç.',
    'Parkuru kaydet, “Cihaza gönder”e bas ve saati senkronla.',
  ],
  garminHint: 'Listede Garmin Connect yoksa connect.garmin.com üzerinden içe aktar.',
  polarSteps: [
    'GPX’i indir.',
    'flow.polar.com’da Favoriler → “Rota içe aktar” ile dosyayı yükle.',
    'Telefondaki Polar Flow uygulamasıyla saati senkronla.',
  ],
  otherSteps: [
    'GPX’i indir ya da paylaş.',
    'Saatinin uygulamasında rota / GPX içe aktarmayı aç ve dosyayı seç.',
    'Saati senkronla.',
  ],
}
type Dict = typeof tr
const en: Dict = {
  run: 'Run',
  trail: 'Trail',
  road: 'Road',
  gravel: 'Gravel',
  mtb: 'MTB',
  swim: 'Swim',
  untitled: 'Untitled route',
  namePh: 'Name this route',
  search: 'Search places',
  noResults: 'No results',
  searchFail: 'Search is not responding right now',
  emptyTitle: 'Tap the map to start drawing',
  emptyBody: 'Each tap extends the route along roads and trails.',
  emptySwim: 'Each tap extends the route in a straight line across the water.',
  open: 'Open GPX',
  distance: 'Distance',
  gain: 'Climb',
  loss: 'Descent',
  steepest: 'Steepest',
  points: 'Points',
  undo: 'Undo',
  redo: 'Redo',
  snap: 'Snap to paths',
  free: 'Draw freely',
  reverse: 'Reverse',
  loop: 'Back to start',
  back: 'Out and back',
  clear: 'Clear',
  send: 'Send to watch',
  copy: 'Copy link',
  copied: 'Link copied',
  more: 'More',
  close: 'Close',
  del: 'Delete point',
  layers: 'Day / night',
  terrain: '3D terrain',
  locate: 'My location',
  credits: 'Map credits',
  noLocation: 'Could not get your location. Check the browser permission.',
  routing: 'Finding the way',
  failed: 'No path found for this part, or the server did not respond.',
  retry: 'Try again',
  straight: 'Use a straight line',
  noProfile: 'Elevation data unavailable',
  badLink: 'This link is broken or was copied incompletely.',
  badFile: 'This file has no readable GPX route.',
  drop: 'Drop the GPX file',
  watch: 'Which watch?',
  other: 'Other',
  download: 'Download GPX',
  share: 'Share GPX',
  polarModel: 'Your model',
  polarNote: 'Polar squeezes long routes down to this many points. We trim it first so the corners survive.',
  garminPhone: [
    'Tap “Share GPX” and pick Garmin Connect.',
    'Choose the activity type and save the course.',
    'On the course screen, tap “Send to device”.',
  ],
  garminDesk: [
    'Download the GPX.',
    'On connect.garmin.com open Training → Courses → Import and choose the file.',
    'Save the course, press “Send to device” and sync the watch.',
  ],
  garminHint: 'If Garmin Connect is not in the list, import it at connect.garmin.com.',
  polarSteps: [
    'Download the GPX.',
    'On flow.polar.com go to Favorites → “Import route” and upload the file.',
    'Sync the watch with the Polar Flow app on your phone.',
  ],
  otherSteps: [
    'Download or share the GPX.',
    'Open route / GPX import in your watch’s app and choose the file.',
    'Sync the watch.',
  ],
}

export type Lang = 'tr' | 'en'
const saved = localStorage.getItem('gpxsketch.lang')
let lang: Lang = saved === 'tr' || saved === 'en' ? saved : navigator.language.startsWith('tr') ? 'tr' : 'en'
document.documentElement.lang = lang
const subs = new Set<() => void>()
export function setLang(l: Lang) {
  lang = l
  localStorage.setItem('gpxsketch.lang', l)
  document.documentElement.lang = l
  for (const f of subs) f()
}
const subscribe = (f: () => void) => {
  subs.add(f)
  return () => {
    subs.delete(f)
  }
}
export function useT() {
  const l = useSyncExternalStore(subscribe, () => lang)
  return { t: l === 'tr' ? tr : en, lang: l }
}
export const km = (m: number, l: Lang) =>
  (m / 1000).toLocaleString(l, { minimumFractionDigits: m < 100000 ? 2 : 1, maximumFractionDigits: m < 100000 ? 2 : 1 })
