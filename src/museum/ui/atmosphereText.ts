/** The short way to the words of the light and weather controls (i18n/en.ts, `atmos.*`). */
import { translate, useLang } from '../i18n'
import type { DictKey } from '../i18n/en'

type Atmos<K> = K extends `atmos.${infer R}` ? R : never
export type AtmosKey = Atmos<DictKey>

export function useAtmosText() {
  const lang = useLang()
  return (k: AtmosKey) => translate(lang, `atmos.${k}`)
}
