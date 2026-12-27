import { describe, expect, it } from 'vitest'
import { CLAUDE_QUIZ, hrefFor, linksForTask, linksOfCategory, makeStudyLink, MAX_STUDY_LINKS, sanitizeCategoryLinks, sanitizeStudyLinks, toStudyUrl } from './study-links'

describe('toStudyUrl', () => {
  it('takes web addresses, with or without https', () => {
    expect(toStudyUrl(' https://moodle.example.org/course?id=3 ')).toBe('https://moodle.example.org/course?id=3')
    expect(toStudyUrl('moodle.example.org/course')).toBe('https://moodle.example.org/course')
  })

  it('turns Windows paths into VS Code links', () => {
    expect(toStudyUrl('C:\\code\\my lab #1')).toBe('vscode://file/C:/code/my%20lab%20%231')
    expect(toStudyUrl('"C:\\code\\lab"')).toBe('vscode://file/C:/code/lab')
  })

  it('refuses everything else', () => {
    for (const bad of ['', 'notes', 'javascript:alert(1)', ' JavaScript:alert(1)', 'java\nscript:alert(1)', 'data:text/html,x', 'file:///C:/a.pdf', 'vscode://some.extension/run', 'claude://code/new?q=x', `https://a.example/${'x'.repeat(2000)}`]) {
      expect(toStudyUrl(bad), bad).toBeNull()
    }
  })
})

describe('study links', () => {
  it('names a link after its site or folder', () => {
    expect(makeStudyLink('', 'www.example.org/a')?.label).toBe('example.org')
    expect(makeStudyLink('', 'C:\\code\\my lab\\')?.label).toBe('my lab')
    expect(makeStudyLink(' Slides ', 'example.org')?.label).toBe('Slides')
  })

  it('fills the task name into the address, encoded', () => {
    expect(hrefFor(CLAUDE_QUIZ, 'Fields & $& waves')).toBe('claude://claude.ai/new?q=Quiz%20me%20on%3A%20Fields%20%26%20%24%26%20waves')
  })

  it('repairs saved lists: unsafe and repeated links go, and there is a cap', () => {
    const ok = { label: 'A', url: 'https://a.example/' }
    expect(sanitizeStudyLinks([ok, ok, { label: 'x', url: 'javascript:alert(1)' }, null, 5])).toEqual([ok])
    expect(sanitizeStudyLinks(Array.from({ length: 30 }, (_, i) => ({ label: '', url: `https://a.example/${i}` })))).toHaveLength(MAX_STUDY_LINKS)
    expect(sanitizeStudyLinks([CLAUDE_QUIZ])).toEqual([CLAUDE_QUIZ])
    expect(sanitizeStudyLinks('junk')).toEqual([])
    expect(sanitizeCategoryLinks({ ' GEE ': [ok], '': [ok], empty: [] })).toEqual({ gee: [ok] })
  })

  it("shows a task's own links, then its category's, without repeats", () => {
    const a = { label: 'A', url: 'https://a.example/' }
    const b = { label: 'B', url: 'https://b.example/' }
    expect(linksForTask({ links: [a], category: 'Gee ' }, { gee: [b, a] })).toEqual([a, b])
    expect(linksOfCategory({}, 'constructor')).toEqual([])
    expect(linksOfCategory({}, '')).toEqual([])
  })
})
