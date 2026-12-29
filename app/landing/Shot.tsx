'use client'

import { useState, type CSSProperties } from 'react'

/**
 * A captured pavilion frame. Missing or failing to load → a quiet clay-ring panel with the
 * picture's label, never a broken-image icon.
 */
export function Shot({ src, alt, label, className = '', style }: { src: string | null; alt: string; label: string; className?: string; style?: CSSProperties }) {
  const [failed, setFailed] = useState(false)
  return (
    <span className={`lp-shot ${className}`}>
      {src && !failed ? (
        <img src={src} alt={alt} style={style} loading="lazy" decoding="async" onError={() => setFailed(true)} />
      ) : (
        <span className="lp-shot__ph" role={alt ? 'img' : undefined} aria-label={alt || undefined} aria-hidden={alt ? undefined : true}>
          <span>{label}</span>
        </span>
      )}
    </span>
  )
}
