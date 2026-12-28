/**
 * Type scale: text-xs (12 px) is the smallest size; hints and secondary
 * text use text-stone-400 or lighter (>= 4.5:1 on the near-black
 * backgrounds; stone-500 is about 4:1, stone-600 about 2.5:1). Use stone-500
 * only for inactive/decorative text.
 */
/**
 * Shared Tailwind class strings: one place for the app's form fields,
 * buttons and chips, so screens stay consistent (review O7).
 */

/** Label above a form field. */
export const fieldLabel = 'block text-sm font-medium text-stone-300'
/** Full-width text/date/select input in forms. */
export const fieldInput = 'mt-1 w-full px-3 py-2 bg-stone-900/70 border border-stone-600 rounded-xl text-stone-100 transition-colors'

/** Small secondary button (header, tree toolbar). */
export const buttonSmall =
  'text-xs px-3 py-1.5 rounded-full bg-stone-800/80 hover:bg-stone-700 text-stone-200 border border-stone-700 transition active:scale-95 disabled:opacity-50'
/** Small toggle button; pass whether it is on. */
export function toggleSmall(on: boolean): string {
  return `text-xs px-3 py-1.5 rounded-full border transition active:scale-95 ${
    on ? 'bg-emerald-800 text-emerald-100 border-emerald-700' : 'bg-stone-800 hover:bg-stone-700 text-stone-300 border-stone-700'
  }`
}
/** Primary action (Save, Create). */
export const buttonPrimary = 'px-4 py-2 bg-emerald-700 rounded-full hover:bg-emerald-600 text-white transition active:scale-95'
/** Item in a dropdown menu. */
export const menuItem =
  'w-full text-left px-3 py-1.5 text-sm text-stone-300 hover:bg-stone-800 hover:text-stone-50 disabled:opacity-40 disabled:cursor-not-allowed'
/** Section heading inside a panel. */
export const sectionHeading = 'text-sm font-semibold text-stone-300 mb-2'
/** Floating panel over the living backdrop. */
export const panel = 'glass rounded-2xl'
/** Round icon-only button. */
export const iconButton =
  'inline-flex h-9 w-9 items-center justify-center rounded-full text-stone-300 hover:text-stone-50 hover:bg-stone-700/60 transition active:scale-95'
/** Small quick-choice chips. */
const chip = 'rounded-full border px-2 py-0.5 text-xs transition-colors'
export const chipOff = `${chip} border-stone-700 bg-stone-900/60 text-stone-300 hover:border-stone-500 hover:text-stone-50`
export const chipOn = `${chip} border-emerald-600 bg-emerald-900/50 text-emerald-100`
