import { describe, expect, it } from 'vitest'
import { aiInstructions, exampleTaskFile } from './ai-import'
import { parseTaskImport, planTaskImport } from './task-import'

const today = '2026-12-28'
const text = (over = {}) => aiInstructions({ today, categories: ['Physics', 'Say "hi"'], boards: ['Uni'], ...over })

describe('instructions for an AI', () => {
  it('the example in them imports cleanly, with every field used', () => {
    const parsed = parseTaskImport(JSON.stringify(exampleTaskFile(today)))
    if (!parsed.ok) throw new Error(parsed.error)
    expect(parsed.skipped).toEqual([])
    expect(parsed.items.flatMap((i) => i.repairs)).toEqual([])
    const [chapter, cards] = planTaskImport([], parsed).toAdd
    expect(chapter.subtasks[0]).toMatchObject({ name: 'Read pp. 1-20', estimatedTime: 45, difficulty: 4, dueDay: '2026-12-30' })
    expect(cards).toMatchObject({ repeatType: 'weekly', repeatDays: [1, 3, 5], subtasks: [] })
    expect(text()).toContain(JSON.stringify(exampleTaskFile(today), null, 2))
  })

  it("name today and the user's categories and boards", () => {
    expect(text()).toContain('Today is 2026-12-28')
    expect(text()).toContain('My categories: "Physics", "Say \\"hi\\""')
    expect(text()).toContain('My boards: "Uni"')
    const empty = text({ categories: [], boards: [] })
    expect(empty).not.toMatch(/My categories|My boards/)
    expect(empty).toContain('Leave "board" out')
  })

  it('an answer with words and a code fence around it is read', () => {
    const json = JSON.stringify(exampleTaskFile(today), null, 2)
    for (const answer of [json, `\`\`\`json\n${json}\n\`\`\``, `Here is your plan:\n\n\`\`\`\n${json}\n\`\`\`\nGood luck!`]) expect(parseTaskImport(answer)).toMatchObject({ ok: true, sourceId: 'physics-exam' })
    for (const bad of ['Sure! Which exams?', '} {', '{ not json }']) expect(parseTaskImport(bad)).toMatchObject({ ok: false })
  })
})
