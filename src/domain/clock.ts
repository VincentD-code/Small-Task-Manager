/** Times of day as the user reads them: 15:46 or 3:46 PM. Pure. */
export function timeOfDay(at: Date | number, h24: boolean): string {
  return new Date(at).toLocaleTimeString(h24 ? 'en-GB' : 'en-US', h24 ? { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' } : { hour: 'numeric', minute: '2-digit' })
}

/** Without AM or PM, for a clock that shows now. */
export const shortTime = (at: Date | number, h24: boolean): string => timeOfDay(at, h24).replace(/\s?[AP]M$/i, '')

/** A full hour on the calendar: "15:00" or "3 PM". */
export function hourOfDay(hour: number, h24: boolean): string {
  return h24 ? `${String(hour).padStart(2, '0')}:00` : `${hour % 12 || 12} ${hour < 12 ? 'AM' : 'PM'}`
}
