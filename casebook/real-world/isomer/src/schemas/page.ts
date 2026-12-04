// From opengovsg/isomer, apps/studio/src/schemas/page.ts (MIT, see ../../LICENSE).
// Only the one export schedule.ts uses is kept; the rest of the file needs the Isomer database and components.
import { z } from "zod"

export const basePageSchema = z.object({
  pageId: z.number().min(1),
  siteId: z.number().min(1),
})
