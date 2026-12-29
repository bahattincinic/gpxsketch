import { useSyncExternalStore } from 'react'

type InstallEvent = Event & { prompt: () => Promise<void> }
type State = { update: boolean; install: boolean }

let state: State = { update: false, install: false }
let waiting: ServiceWorker | null = null
let installEvent: InstallEvent | null = null
const subs = new Set<() => void>()
const set = (patch: Partial<State>) => {
  state = { ...state, ...patch }
  for (const f of subs) f()
}

export const usePwa = () =>
  useSyncExternalStore(
    (f) => {
      subs.add(f)
      return () => {
        subs.delete(f)
      }
    },
    () => state,
  )

export const standalone = () =>
  matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true
/** iPhones and iPads have no install button for sites; people add them from the share menu. */
export const isApple = () =>
  /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.userAgent.includes('Mac') && navigator.maxTouchPoints > 1)

export async function install() {
  await installEvent?.prompt()
  installEvent = null
  set({ install: false })
}

export const dismissUpdate = () => set({ update: false })

let reloading = false
export function applyUpdate() {
  reloading = true
  waiting?.postMessage('update')
}

export function startPwa() {
  addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault()
    installEvent = e as InstallEvent
    set({ install: true })
  })
  addEventListener('appinstalled', () => set({ install: false }))
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return

  navigator.serviceWorker.addEventListener('controllerchange', () => {
    // The first visit also changes the controller; only reload when the user asked for it.
    if (reloading) location.reload()
  })
  navigator.serviceWorker
    .register('./sw.js')
    .then((reg) => {
      const offer = (w: ServiceWorker | null) => {
        if (!w || !navigator.serviceWorker.controller) return
        waiting = w
        set({ update: true })
      }
      offer(reg.waiting)
      reg.addEventListener('updatefound', () => {
        const w = reg.installing
        w?.addEventListener('statechange', () => w.state === 'installed' && offer(w))
      })
      // An installed app can stay open for days.
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') reg.update().catch(() => {})
      })
    })
    .catch(() => {})
}
