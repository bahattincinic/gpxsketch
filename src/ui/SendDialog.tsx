import { Download, Link, Share, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { fileName, toGpx } from '../lib/gpx'
import { useT } from '../lib/i18n'
import type { Packed } from '../lib/share'

type Brand = 'garmin' | 'polar' | 'other'
const KEY = 'gpxsketch.watch'

export function SendDialog({ route, onClose, onCopy }: { route: Packed; onClose: () => void; onCopy: () => void }) {
  const { t } = useT()
  const ref = useRef<HTMLDialogElement>(null)
  const [brand, setBrand] = useState<Brand>(() => (localStorage.getItem(KEY) as Brand) || 'garmin')
  const [polarMax, setPolarMax] = useState(500)
  useEffect(() => ref.current!.showModal(), [])
  useEffect(() => localStorage.setItem(KEY, brand), [brand])

  const name = route.name.trim() || t.untitled
  const file = new File(
    [toGpx(name, route.pts, brand === 'polar' ? polarMax : Infinity, brand === 'polar' ? [] : route.notes)],
    fileName(name),
    {
      type: 'application/gpx+xml',
    },
  )
  const touch = matchMedia('(pointer: coarse)').matches
  const canShare = touch && !!navigator.canShare?.({ files: [file] })

  const download = () => {
    const a = document.createElement('a')
    a.href = URL.createObjectURL(file)
    a.download = file.name
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 10000)
  }
  const share = () => navigator.share({ files: [file] }).catch((e) => e.name !== 'AbortError' && download())

  const steps =
    brand === 'polar' ? t.polarSteps : brand === 'other' ? t.otherSteps : canShare ? t.garminPhone : t.garminDesk
  const shareFirst = canShare && brand !== 'polar'
  const DownloadBtn = (
    <button type="button" className={shareFirst ? 'btn' : 'btn primary'} onClick={download}>
      <Download size={18} />
      {t.download}
    </button>
  )

  return (
    // biome-ignore lint/a11y/useKeyWithClickEvents: closes on a backdrop click; Escape already closes a dialog
    <dialog
      ref={ref}
      className="send"
      onClose={onClose}
      onClick={(e) => e.target === ref.current && ref.current!.close()}
    >
      <div className="send-body">
        <header>
          <h2>{t.watch}</h2>
          <button type="button" className="icon" aria-label={t.close} onClick={() => ref.current!.close()}>
            <X size={20} />
          </button>
        </header>
        <div className="seg" role="group" aria-label={t.watch}>
          {(['garmin', 'polar', 'other'] as Brand[]).map((b) => (
            <button type="button" key={b} aria-pressed={brand === b} onClick={() => setBrand(b)}>
              {b === 'other' ? t.other : b === 'garmin' ? 'Garmin' : 'Polar'}
            </button>
          ))}
        </div>
        {brand === 'polar' && (
          <>
            <div className="models" role="group" aria-label={t.polarModel}>
              <button type="button" aria-pressed={polarMax === 500} onClick={() => setPolarMax(500)}>
                <b>500</b>Grit X, Grit X Pro, Pacer Pro, Vantage V, V2
              </button>
              <button type="button" aria-pressed={polarMax === 1500} onClick={() => setPolarMax(1500)}>
                <b>1500</b>Grit X2, X2 Pro, Vantage M3, V3, Street X
              </button>
            </div>
            <p className="hint">{t.polarNote}</p>
          </>
        )}
        <ol>
          {steps.map((s) => (
            <li key={s}>{s}</li>
          ))}
        </ol>
        {brand === 'garmin' && canShare && <p className="hint">{t.garminHint}</p>}
        <footer>
          {shareFirst && (
            <button type="button" className="btn primary" onClick={share}>
              <Share size={18} />
              {t.share}
            </button>
          )}
          {DownloadBtn}
          <button type="button" className="btn" onClick={onCopy}>
            <Link size={18} />
            {t.copy}
          </button>
        </footer>
      </div>
    </dialog>
  )
}
