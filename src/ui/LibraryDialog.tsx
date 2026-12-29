import { CheckCircle2, Download, Smartphone, Trash2, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { km, useT } from '../lib/i18n'
import { library, type Saved, useLibrary } from '../lib/library'
import { TooBig } from '../lib/offline'
import { install, isApple, standalone, usePwa } from '../lib/pwa'

type Props = { current?: string; onOpen: (s: Saved) => void; onLink: (code: string) => void; onClose: () => void }

export function LibraryDialog({ current, onOpen, onLink, onClose }: Props) {
  const { t, lang } = useT()
  const ref = useRef<HTMLDialogElement>(null)
  const list = useLibrary()
  const pwa = usePwa()
  const [busy, setBusy] = useState<{ id: string; share: number } | null>(null)
  const [problem, setProblem] = useState<{ id: string; text: string } | null>(null)
  const [link, setLink] = useState('')
  const job = useRef<AbortController | null>(null)
  useEffect(() => {
    ref.current!.showModal()
    return () => job.current?.abort()
  }, [])

  const download = async (id: string) => {
    const ctl = new AbortController()
    job.current = ctl
    setProblem(null)
    setBusy({ id, share: 0 })
    try {
      await library.download(id, (share) => setBusy({ id, share }), ctl.signal)
    } catch (e) {
      // Stops the other parallel requests too.
      ctl.abort()
      setProblem({ id, text: e instanceof TooBig ? t.mapTooBig : t.mapFail })
    }
    setBusy(null)
  }
  const openLink = (text: string) => {
    setLink(text)
    const code = text.match(/#r=([\w-]+)/)?.[1]
    if (!code) return
    onLink(code)
    ref.current!.close()
  }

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
          <h2>{t.myRoutes}</h2>
          <button type="button" className="icon" aria-label={t.close} onClick={() => ref.current!.close()}>
            <X size={20} />
          </button>
        </header>
        {list.length ? (
          <ul className="saved">
            {list.map((s) => (
              <li key={s.id} aria-current={s.id === current}>
                <button
                  type="button"
                  className="open"
                  onClick={() => {
                    onOpen(s)
                    ref.current!.close()
                  }}
                >
                  <b>{s.name || t.untitled}</b>
                  <span>
                    {t[s.sport]} · {km(s.metres, lang)} km
                    {s.sport !== 'swim' && ` · ↑ ${Math.round(s.gain)} m`}
                  </span>
                </button>
                {s.offline != null ? (
                  <span className="ready">
                    <CheckCircle2 size={16} />
                    {t.offlineReady(Math.max(1, Math.round(s.offline / 1048576)))}
                  </span>
                ) : (
                  <button type="button" className="get" disabled={!!busy} onClick={() => download(s.id)}>
                    <Download size={16} />
                    {busy?.id === s.id ? `%${Math.round(busy.share * 100)}` : t.getMap}
                  </button>
                )}
                <button
                  type="button"
                  className="icon"
                  aria-label={`${t.delRoute}: ${s.name || t.untitled}`}
                  disabled={busy?.id === s.id}
                  onClick={() => confirm(`${s.name || t.untitled}\n${t.delRouteAsk}`) && library.remove(s.id)}
                >
                  <Trash2 size={16} />
                </button>
                {problem?.id === s.id && <p role="alert">{problem.text}</p>}
              </li>
            ))}
          </ul>
        ) : (
          <p className="hint">{t.noSaved}</p>
        )}
        <input
          className="paste"
          type="url"
          value={link}
          onChange={(e) => openLink(e.target.value)}
          placeholder={t.pasteLink}
          aria-label={t.pasteLink}
        />
        {pwa.install ? (
          <button type="button" className="btn" onClick={install}>
            <Smartphone size={18} />
            {t.install}
          </button>
        ) : isApple() && !standalone() ? (
          <p className="hint">{t.installApple}</p>
        ) : null}
      </div>
    </dialog>
  )
}
