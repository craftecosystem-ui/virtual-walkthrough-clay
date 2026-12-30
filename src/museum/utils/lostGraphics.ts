/**
 * When the browser takes the graphics away (a driver that restarts, memory that runs out), the old picture cannot go on,
 * also where the graphics come back: what lay on the graphics card is gone and the canvas stays white. So the museum
 * builds its picture anew once, one level of quality lower, where the visitor stands. If that is lost as well it says that
 * this browser cannot show it (App.tsx). The lower level holds for this visit only: the visitor's own choice stays.
 */
import { QUALITY_ORDER, type QualityTier } from '../config/quality'

/** The level to build the picture at after a loss; null when it was built anew before. */
export function levelAfterLoss(tier: QualityTier, rebuilt: boolean): QualityTier | null {
  return rebuilt ? null : QUALITY_ORDER[Math.max(0, QUALITY_ORDER.indexOf(tier) - 1)]
}
