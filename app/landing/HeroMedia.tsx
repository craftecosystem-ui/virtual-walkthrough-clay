'use client'

import { useEffect, useRef, useState, type CSSProperties } from 'react'

/**
 * Full-bleed hero picture. The still (a real captured frame of the pavilion) renders first;
 * a short muted loop recorded from the museum fades in over it once it is actually playing —
 * but only on wider screens, with motion allowed and no data-saver. `style`: the place of the still
 * that stays in sight, for the film too, whose first frame it is.
 */
export function HeroMedia({ poster, films, alt, style }: { poster: string | null; /** the same film at its addresses and in its forms, asked for one after the other until one plays */ films: string[]; alt: string; style?: CSSProperties }) {
  const [useVideo, setUseVideo] = useState(false)
  const [playing, setPlaying] = useState(false)
  const ref = useRef<HTMLVideoElement>(null)
  const any = films.length > 0

  useEffect(() => {
    if (!any) return
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)')
    const wide = window.matchMedia('(min-width: 700px)')
    const saveData = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData === true
    const decide = () => setUseVideo(!reduce.matches && wide.matches && !saveData)
    decide()
    reduce.addEventListener('change', decide)
    wide.addEventListener('change', decide)
    return () => {
      reduce.removeEventListener('change', decide)
      wide.removeEventListener('change', decide)
    }
  }, [any])

  // Only reveal the film once a real (non-black) frame is on screen; on a stall or a decode
  // error it hides again, so the hero never shows an empty black rectangle over the still.
  const reveal = () => {
    const el = ref.current
    if (!el) return
    try {
      const c = document.createElement('canvas')
      c.width = 32
      c.height = 18
      const g = c.getContext('2d', { willReadFrequently: true })
      if (g) {
        g.drawImage(el, 0, 0, 32, 18)
        const d = g.getImageData(0, 0, 32, 18).data
        let sum = 0
        for (let i = 0; i < d.length; i += 4) sum += d[i] + d[i + 1] + d[i + 2]
        if (sum / (d.length / 4) / 3 < 24) {
          // decoded frame is (near) black — try again on a later frame
          window.setTimeout(() => (el.paused ? undefined : reveal()), 400)
          return
        }
      }
    } catch {
      /* canvas unavailable: trust the playing event */
    }
    setPlaying(true)
  }

  // Neither form can be played: the still stays.
  const giveUp = () => {
    setPlaying(false)
    setUseVideo(false)
  }

  // Pause while the hero is off screen / the tab is hidden.
  useEffect(() => {
    const el = ref.current
    if (!useVideo || !el) return
    const root = el.closest<HTMLElement>('.lp') ?? undefined
    const io = new IntersectionObserver(([e]) => (e.isIntersecting && !document.hidden ? el.play().catch(() => {}) : el.pause()), { root, threshold: 0.05 })
    io.observe(el)
    return () => io.disconnect()
  }, [useVideo])

  return (
    <div className="lp-hero__media" role="img" aria-label={alt}>
      {poster ? <img className="lp-hero__still" src={poster} alt="" style={style} fetchPriority="high" decoding="async" /> : <div className="lp-hero__still lp-hero__still--empty" />}
      {useVideo && any && (
        <video
          ref={ref}
          className={`lp-hero__video${playing ? ' is-playing' : ''}`}
          style={style}
          poster={poster ?? undefined}
          crossOrigin="anonymous"
          muted
          loop
          playsInline
          autoPlay
          preload="auto"
          aria-hidden="true"
          tabIndex={-1}
          onPlaying={reveal}
          onWaiting={() => setPlaying(false)}
          onError={giveUp}
        >
          {films.map((f, i) => <source key={f} src={f} type={f.endsWith('.webm') ? 'video/webm' : 'video/mp4'} onError={i === films.length - 1 ? giveUp : undefined} />)}
        </video>
      )}
    </div>
  )
}
