import { describe, expect, it } from 'vitest'
import { withDetail, parseQuickAdd } from './quick-parse'

// Wednesday 23 Dec 2026, afternoon.
const now = new Date(2026, 11, 23, 15)
const p = (s: string, cats: string[] = []) => parseQuickAdd(s, now, cats)

describe('quick add parsing', () => {
  it('reads the example: course, tomorrow, 2 h, difficulty 7', () => {
    expect(p('GEE ch. 3 tomorrow 2h d7', ['GEE', 'NV'])).toEqual({
      name: 'GEE ch. 3', difficulty: 7, estimatedTime: 120, dueDay: '2026-12-24',
      repeatType: 'none', repeatInterval: 0, category: 'GEE', boardId: null,
    })
  })

  it('reads the examples shown in the app (add box placeholder, welcome card)', () => {
    expect(p('Do the laundry tomorrow 1h d3')).toEqual({
      name: 'Do the laundry', difficulty: 3, estimatedTime: 60, dueDay: '2026-12-24',
      repeatType: 'none', repeatInterval: 0, category: null, boardId: null,
    })
    expect(p('Call the dentist friday d4')).toMatchObject({ name: 'Call the dentist', difficulty: 4, dueDay: '2026-12-25' })
  })

  it('reads estimates in several spellings', () => {
    expect(p('a 45m').estimatedTime).toBe(45)
    expect(p('a 45min').estimatedTime).toBe(45)
    expect(p('a 1.5h').estimatedTime).toBe(90)
    expect(p('a 1h30').estimatedTime).toBe(90)
    expect(p('a 2,5h').estimatedTime).toBe(150)
  })

  it('reads due days: weekday (today included), in N days, German and ISO dates', () => {
    expect(p('a fri').dueDay).toBe('2026-12-25')
    expect(p('a wednesday').dueDay).toBe('2026-12-23')
    expect(p('a in 3 days').dueDay).toBe('2026-12-26')
    expect(p('a 31.12.').dueDay).toBe('2026-12-31')
    expect(p('a 5.1.').dueDay).toBe('2027-01-05') // long past this year → next year
    expect(p('a 21.12.').dueDay).toBe('2026-12-21') // two days ago: this year, overdue
    expect(p('a 30.2.').dueDay).toBeNull()
    expect(p('a 30.2.').name).toBe('a 30.2.')
    expect(p('a 2027-02-01').dueDay).toBe('2027-02-01')
  })

  it('reads repeats and #categories; quotes keep words as typed', () => {
    expect(p('water plants every 3 days #Home')).toMatchObject({ name: 'water plants', repeatType: 'every_x_days', repeatInterval: 3, category: 'Home' })
    expect(p('stretch daily')).toMatchObject({ name: 'stretch', repeatType: 'daily' })
    expect(p('"Monday notes" d2')).toMatchObject({ name: 'Monday notes', difficulty: 2, dueDay: null })
    expect(p('Month review').dueDay).toBeNull() // "month" is not Monday
    expect(p('d11 thing')).toMatchObject({ name: 'd11 thing', difficulty: null })
  })

  it('keeps ordinary words that only look like details, unless they end the text', () => {
    expect(p('Read Sun Tzu')).toMatchObject({ name: 'Read Sun Tzu', dueDay: null })
    expect(p('Read the daily news')).toMatchObject({ name: 'Read the daily news', repeatType: 'none' })
    expect(p('Weekly review friday')).toMatchObject({ name: 'Weekly review', repeatType: 'none', dueDay: '2026-12-25' })
    expect(p('Buy 2m cable')).toMatchObject({ name: 'Buy 2m cable', estimatedTime: null })
    expect(p('gym sat 45m d2 weekly')).toMatchObject({ name: 'gym', dueDay: '2026-12-26', estimatedTime: 45, difficulty: 2, repeatType: 'weekly' })
    expect(p('Call mum tomorrow about rent')).toMatchObject({ name: 'Call mum about rent', dueDay: '2026-12-24' })
  })

  it('reads "every …" as a repeat', () => {
    expect(p('every friday gym')).toMatchObject({ name: 'gym', repeatType: 'weekly', dueDay: '2026-12-25' })
    expect(p('gym every fri')).toMatchObject({ name: 'gym', repeatType: 'weekly', dueDay: '2026-12-25' })
    expect(p('gym every mon, wed and fri 1h')).toMatchObject({ name: 'gym', repeatType: 'weekly', repeatDays: [1, 3, 5], estimatedTime: 60 })
    expect(p('gym every tue thu')).toMatchObject({ name: 'gym', repeatDays: [2, 4] })
    expect(p('every weekday standup')).toMatchObject({ name: 'standup', repeatDays: [1, 2, 3, 4, 5] })
    expect(p('every friday sun salute')).toMatchObject({ name: 'sun salute', repeatDays: [5] })
    expect(p('every friday and more')).toMatchObject({ name: 'and more', repeatDays: [5] })
    expect(p('gym every week')).toMatchObject({ name: 'gym', repeatType: 'weekly', dueDay: null })
    expect(p('every day stretch')).toMatchObject({ name: 'stretch', repeatType: 'daily' })
    expect(p('thank every teacher')).toMatchObject({ name: 'thank every teacher', repeatType: 'none' })
  })

  it('puts a task on the board named with @, and leaves other @words alone', () => {
    const boards = [{ id: 'b1', name: 'Summer job' }]
    expect(parseQuickAdd('Send invoice @summerjob', new Date(), [], boards)).toMatchObject({ name: 'Send invoice', boardId: 'b1' })
    expect(parseQuickAdd('Mail @anna', new Date(), [], boards)).toMatchObject({ name: 'Mail @anna', boardId: null })
  })

  it('the quick buttons replace one detail and keep the rest as typed', () => {
    expect(withDetail('Buy "big  bag" tomorrow 1h', 'dueDay', 'today')).toBe('Buy "big  bag" 1h today')
    expect(withDetail('Essay in 3 days d7', 'dueDay', '')).toBe('Essay d7')
    expect(withDetail('Buy 2m cable', 'estimatedTime', '30min')).toBe('Buy 2m cable 30min')
    expect(withDetail('Club every friday', 'dueDay', 'tomorrow')).toBe('Club every friday tomorrow')
  })
})
