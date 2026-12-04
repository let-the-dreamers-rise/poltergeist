// From opengovsg/isomer, apps/studio/src/components/Select/TimeSelect.tsx (MIT, see ../../../LICENSE).
// Only the helper schedule.ts uses is kept; the React select component is left out.
import { parse } from "date-fns"

/**
 * Parses a time string in the format "HH:mm" to a Date object set to today's date
 * @param time Time string in the format "HH:mm"
 * @returns
 */
export const parseTimeStringToDate = (time: string): Date => {
  return parse(time, "HH:mm", new Date())
}
