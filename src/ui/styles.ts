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
export const fieldInput = 'mt-1 w-full px-3 py-2 bg-stone-900 border border-stone-600 rounded text-stone-100'

/** Small secondary button (header, tree toolbar). */
export const buttonSmall =
  'text-xs px-3 py-1.5 rounded bg-stone-800 hover:bg-stone-700 text-stone-300 border border-stone-700 transition-colors'
/** Small toggle button; pass whether it is on. */
export function toggleSmall(on: boolean): string {
  return `text-xs px-3 py-1.5 rounded border transition-colors ${
    on ? 'bg-emerald-800 text-emerald-100 border-emerald-700' : 'bg-stone-800 hover:bg-stone-700 text-stone-300 border-stone-700'
  }`
}
/** Primary action (Save, Create). */
export const buttonPrimary = 'px-4 py-2 bg-emerald-700 rounded hover:bg-emerald-600 text-white'
/** Item in a dropdown menu. */
export const menuItem =
  'w-full text-left px-3 py-1.5 text-sm text-stone-300 hover:bg-stone-800 hover:text-stone-50 disabled:opacity-40 disabled:cursor-not-allowed'
/** Section heading inside a panel. */
export const sectionHeading = 'text-sm font-semibold text-stone-300 mb-2'
