/**
 * "Study with": links to what a task is studied with (a course page, a VS
 * Code folder, a Claude chat), opened from the focus bar. A list belongs to
 * one task or to a whole category.
 */
import { categoryKey } from './categories'
import { asRecord, asRecords } from './sanitize'

export interface StudyLink {
  label: string
  url: string
}

/** Links by `categoryKey`, shared by every task in the category. */
export type CategoryLinks = Record<string, StudyLink[]>

export const MAX_STUDY_LINKS = 12
export const MAX_LINK_LABEL = 40
const MAX_LINK_URL = 2000
const MAX_LINK_CATEGORIES = 200

/** In a link's address: replaced by the task's name when it is opened. */
export const TASK_PLACEHOLDER = '{task}'

/** Opens a new chat in the Claude desktop app with the prompt typed in, not sent. */
export const CLAUDE_QUIZ: StudyLink = {
  label: 'Quiz me (Claude)',
  url: `claude://claude.ai/new?q=${encodeURIComponent('Quiz me on: ')}${TASK_PLACEHOLDER}`,
}

/** Web pages, files and folders in VS Code, and Claude. Never `javascript:` or other apps. */
function isAllowed(address: string): boolean {
  try {
    const { protocol, host, hostname } = new URL(address)
    if (protocol === 'https:' || protocol === 'http:') return hostname !== ''
    return (protocol === 'vscode:' && host === 'file') || (protocol === 'claude:' && host === 'claude.ai')
  } catch {
    return false
  }
}

/**
 * What the user typed as a safe address, or null. A Windows path
 * (`C:\code\lab`) becomes a VS Code link; `moodle.example.org` gets https.
 */
export function toStudyUrl(input: string): string | null {
  // "Copy as path" in Windows adds quotes.
  let address = input.trim().replace(/^"(.*)"$/, '$1')
  if (/^[a-z]:[\\/]/i.test(address)) {
    const path = address.replaceAll('\\', '/').split('/').map((part, i) => (i === 0 ? part : encodeURIComponent(part)))
    address = `vscode://file/${path.join('/')}`
  } else if (/^[^\s/:@]+\.[^\s/:@]+(:\d+)?([/?#]|$)/.test(address)) {
    address = `https://${address}`
  }
  return address.length <= MAX_LINK_URL && isAllowed(address) ? address : null
}

/** A name for a link without one: its site, or the file or folder's name. */
function defaultLabel(url: string): string {
  const { protocol, hostname, pathname } = new URL(url)
  if (protocol === 'claude:') return 'Claude'
  if (protocol !== 'vscode:') return hostname.replace(/^www\./, '')
  const last = pathname.split('/').findLast((part) => part !== '') ?? ''
  try {
    return decodeURIComponent(last) || 'VS Code'
  } catch {
    return last
  }
}

/** A link from what was typed, or null when the address isn't allowed. */
export function makeStudyLink(label: string, address: string): StudyLink | null {
  const url = toStudyUrl(address)
  return url === null ? null : { label: (label.trim() || defaultLabel(url)).slice(0, MAX_LINK_LABEL), url }
}

/** Repair a saved list: unsafe or repeated addresses go, and it is capped. */
export function sanitizeStudyLinks(raw: unknown): StudyLink[] {
  const out: StudyLink[] = []
  for (const r of asRecords(raw)) {
    if (out.length >= MAX_STUDY_LINKS) break
    const link = typeof r.url === 'string' ? makeStudyLink(typeof r.label === 'string' ? r.label : '', r.url) : null
    if (link && !out.some((l) => l.url === link.url)) out.push(link)
  }
  return out
}

export function sanitizeCategoryLinks(raw: unknown): CategoryLinks {
  const entries = Object.entries(asRecord(raw))
    .map(([name, links]) => [categoryKey(name), sanitizeStudyLinks(links)] as const)
    .filter(([key, links]) => key !== '' && links.length > 0)
  return Object.fromEntries(entries.slice(0, MAX_LINK_CATEGORIES))
}

export function linksOfCategory(all: CategoryLinks, category: string): StudyLink[] {
  const key = categoryKey(category)
  return Object.hasOwn(all, key) ? all[key] : []
}

/** What the focus bar shows: the task's own links, then its category's. */
export function linksForTask(task: { links: StudyLink[]; category: string }, all: CategoryLinks): StudyLink[] {
  const own = new Set(task.links.map((l) => l.url))
  return [...task.links, ...linksOfCategory(all, task.category).filter((l) => !own.has(l.url))]
}

/** The address to open, with the task's name filled in. */
export const hrefFor = (link: StudyLink, taskName: string) => link.url.replaceAll(TASK_PLACEHOLDER, () => encodeURIComponent(taskName))

/** Only web pages open in a tab; the others hand over to an app. */
export const isWebLink = (link: StudyLink) => /^https?:/i.test(link.url)
