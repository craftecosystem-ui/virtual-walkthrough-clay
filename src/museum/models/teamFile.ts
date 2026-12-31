/**
 * Which file of a workshop piece a level draws: on Low the ready-made one with small pictures (public/models/team/low/, made by
 * scripts/low-team-models.mjs), everywhere else the file itself. The content always names the file itself.
 */
import { MODEL_SIZES } from '../config/modelSizes.generated'
import { TEAM_MODEL_DIR } from '../config/objects'
import type { QualityTier } from '../config/quality'

/** Is `url` one of the workshop team's GLBs, as the content names it? (They are downloaded ahead and shown once on the graphics card, whatever zone streams.) */
export const isTeamModel = (url: string | undefined): url is string => !!url && url.startsWith(TEAM_MODEL_DIR)

const small = (url: string) => url.replace(TEAM_MODEL_DIR, `${TEAM_MODEL_DIR}low/`)

/** [the file of this level, the other level's, which may stand in while it comes] */
export function teamFiles(url: string, tier: QualityTier): [string, string] {
  const low = small(url), has = isTeamModel(url) && low in MODEL_SIZES
  return tier === 'low' && has ? [low, url] : [url, has ? low : url]
}
export const teamFile = (url: string, tier: QualityTier) => teamFiles(url, tier)[0]
