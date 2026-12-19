// Thin Route Handler wrapper — logic lives in src/server/handlers/prints.ts
import { adminPrintImage } from '@/server/handlers/prints'

export const runtime = 'nodejs'

export const GET = adminPrintImage
