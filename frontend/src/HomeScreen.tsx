import { useEffect, useRef, useState } from 'react'
import { Smartphone } from 'lucide-react'
import './home-screen.css'

interface InstallEvent extends Event {
  prompt(): Promise<void>
  userChoice: Promise<{outcome: 'accepted' | 'dismissed'}>
}
// The native prompt can arrive before login and can only be used once.
let pending: InstallEvent | null = null
let installed = false
if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', event => { event.preventDefault(); pending = event as InstallEvent })
  window.addEventListener('appinstalled', () => { installed = true; pending = null })
}
function standalone() {
  if (typeof window === 'undefined') return true
  return installed || window.matchMedia?.('(display-mode: standalone)').matches || (navigator as Navigator & {standalone?:boolean}).standalone === true
}

export default function HomeScreen({ compact = false }: {compact?: boolean}) {
  const [hidden, setHidden] = useState(standalone)
  const [busy, setBusy] = useState(false)
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const update = () => setHidden(standalone())
    window.addEventListener('appinstalled', update)
    const media = window.matchMedia?.('(display-mode: standalone)')
    media?.addEventListener?.('change', update)
    return () => { window.removeEventListener('appinstalled', update); media?.removeEventListener?.('change', update) }
  }, [])
  if (hidden) return null
  const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  async function activate() {
    const event = pending
    if (!event) { dialog.current?.showModal(); return }
    pending = null; setBusy(true)
    try { await event.prompt(); await event.userChoice } catch { dialog.current?.showModal() }
    finally { setBusy(false) }
  }
  return <><button type="button" className={compact ? 'icon-button' : 'button secondary home-add'} aria-label="افزودن به صفحهٔ اصلی" title="افزودن به صفحهٔ اصلی" disabled={busy} onClick={activate}>
    <Smartphone size={17}/>{!compact && 'افزودن به صفحهٔ اصلی'}
  </button><dialog ref={dialog} className="home-help" aria-label="افزودن به صفحهٔ اصلی" dir="rtl">
    <h2>افزودن حاشیه‌بان به صفحهٔ اصلی</h2>
    {ios ? <p>سایت را در Safari باز کنید. از منوی اشتراک‌گذاری، <bdi>Add to Home Screen</bdi> را انتخاب کنید و <bdi>Add</bdi> را بزنید.</p> : <p>در گوشی اندرویدی، از منوی سه‌نقطهٔ Chrome گزینهٔ «افزودن به صفحهٔ اصلی» (<bdi>Add to Home screen</bdi>) را بزنید. اگر «نصب» یا «ساخت میان‌بر» نمایش داده شد، آن را تأیید کنید.</p>}
    {!window.isSecureContext && <p>روی لینک HTTP شبکهٔ محلی، نصب مستقیم ممکن نیست. میان‌بر فقط در مرورگرهایی که این گزینه را دارند ساخته می‌شود.</p>}
    <p>برای کار با نسخهٔ محلی، گوشی باید به همان وای‌فای وصل باشد و سرور روشن بماند.</p>
    <form method="dialog"><button className="button primary">متوجه شدم</button></form>
  </dialog></>
}
