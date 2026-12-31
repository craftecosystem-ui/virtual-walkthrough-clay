import { Rosette } from './icons'
import { useT } from '../i18n'

/** True when a WebGL2 (or, failing that, WebGL1) context can be created. */
export function hasWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas')
    const gl2 = canvas.getContext('webgl2')
    if (gl2) return true
    const gl = canvas.getContext('webgl') ?? canvas.getContext('experimental-webgl')
    return !!gl
  } catch {
    return false
  }
}

/** `inside`: the graphics were there and were taken away; loading the page again brings the visitor back to where they stood. */
export function WebGLUnsupported({ inside = false }: { inside?: boolean }) {
  const t = useT()
  return (
    <div className="ui-nogl" role="alert">
      <div className="ui-nogl__inner">
        <Rosette style={{ width: 40, height: 40, color: '#8a5a3b', opacity: 0.8 }} />
        <div className="ui-kicker" style={{ marginTop: 18 }}>
          {t('site.kicker')}
        </div>
        <h1 className="ui-nogl__title">{t('site.name')}</h1>
        <p>
          {t(inside ? 'stopped.text' : 'nogl.text')}
        </p>
        {!inside && (
          <ul>
            <li>{t('nogl.tip1')}</li>
            <li>{t('nogl.tip2')}</li>
            <li>{t('nogl.tip3')}</li>
          </ul>
        )}
        <p>
          <button type="button" className="ui-btn ui-btn--ghost" onClick={() => window.location.reload()}>
            {t(inside ? 'update.now' : 'nogl.again')}
          </button>
        </p>
      </div>
    </div>
  )
}
