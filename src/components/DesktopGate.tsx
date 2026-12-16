import { useEffect, useState } from 'react'
import QRCode from 'qrcode'

export function DesktopGate() {
  const [qrSvg, setQrSvg] = useState<string>('')

  useEffect(() => {
    let active = true
    const url = window.location.href

    QRCode.toString(url, {
      type: 'svg',
      margin: 2,
      width: 220,
      color: { dark: '#4A2545', light: '#FFFFFF' },
    })
      .then((svg) => {
        if (active) setQrSvg(svg)
      })
      .catch(() => {
        if (active) setQrSvg('')
      })

    return () => {
      active = false
    }
  }, [])

  return (
    <main className="desktop-gate">
      <section className="desktop-card">
        <p className="brand-eyebrow">Pearl &amp; Co.</p>
        <h1 className="title">Sip Streak</h1>
        <p className="desktop-lead">Sip Streak is made for your phone.</p>

        <div className="qr-frame" aria-label="QR code to open this page on your phone">
          {qrSvg ? (
            <div className="qr-svg" dangerouslySetInnerHTML={{ __html: qrSvg }} />
          ) : (
            <div className="qr-fallback">Preparing QR code...</div>
          )}
        </div>

        <p className="desktop-hint">Scan it with your phone&apos;s camera.</p>
      </section>
    </main>
  )
}
