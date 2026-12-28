import { describe, expect, it } from 'vitest'
import { buildIcs } from './calendar'
import { localDayKey } from './dates'
import { icsEvents, readIcs, type IcsCalendar } from './ics'
import { sanitizeTask } from '../state/taskStore'

const BERLIN = `BEGIN:VTIMEZONE
TZID:Europe/Berlin
BEGIN:DAYLIGHT
TZOFFSETFROM:+0100
RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU
DTSTART:19810329T020000
TZNAME:CEST
TZOFFSETTO:+0200
END:DAYLIGHT
BEGIN:STANDARD
TZOFFSETFROM:+0200
RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU
DTSTART:19961027T030000
TZNAME:CET
TZOFFSETTO:+0100
END:STANDARD
END:VTIMEZONE`

/** As Apple Calendar writes it. */
const file = (events: string, zone = BERLIN) =>
  `BEGIN:VCALENDAR
METHOD:PUBLISH
VERSION:2.0
X-WR-CALNAME:Uni
PRODID:-//Apple Inc.//macOS 26.0//EN
X-APPLE-CALENDAR-COLOR:#1BADF8
X-WR-TIMEZONE:Europe/Berlin
CALSCALE:GREGORIAN
${zone}
${events}
END:VCALENDAR
`.replaceAll('\n', '\r\n')

const event = (lines: string) => `BEGIN:VEVENT\n${lines}\nEND:VEVENT`

const LECTURE = event(`TRANSP:OPAQUE
DTEND;TZID=Europe/Berlin:20261019T113000
UID:LECTURE-1
DTSTAMP:20261001T100000Z
LOCATION:Room 5\\, Main building
DESCRIPTION:Bring the\\nscript
URL;VALUE=URI:https://uni.example/course
SUMMARY:Physics
DTSTART;TZID=Europe/Berlin:20261019T100000
RRULE:FREQ=WEEKLY;UNTIL=20261130T225959Z
EXDATE;TZID=Europe/Berlin:20261102T100000
ATTACH;VALUE=BINARY;ENCODING=BASE64:QUJD
BEGIN:VALARM
ACTION:DISPLAY
TRIGGER:-PT15M
END:VALARM`)
// Moved from Mon 9 Nov 10:00 to Tue 10 Nov 14:00.
const MOVED = event(`UID:LECTURE-1
RECURRENCE-ID;TZID=Europe/Berlin:20261109T100000
SUMMARY:Physics (moved)
DTSTART;TZID=Europe/Berlin:20261110T140000
DTEND;TZID=Europe/Berlin:20261110T153000`)

function calendar(text: string, name = 'Uni.ics'): IcsCalendar {
  const r = readIcs(text, name)
  if (!r.ok) throw new Error(r.error)
  return { id: 'c', importedAt: '', ...r.file }
}

const starts = (c: IcsCalendar, from: string, to: string) =>
  icsEvents(c, from, to)
    .sort((a, b) => a.startMs - b.startMs)
    .map((e) => new Date(e.startMs).toISOString())

describe('calendar files', () => {
  it('reads name, colour and count, and leaves out what is not shown', () => {
    const c = calendar(file(`${LECTURE}\n${MOVED}`))
    expect(c).toMatchObject({ name: 'Uni', color: '#1BADF8', count: 1 })
    expect(c.text).toContain('Europe/Berlin')
    expect(c.text).not.toMatch(/ATTACH|VALARM|DTSTAMP/)
  })

  it('follows a weekly event over the clock change, without dropped and with moved rounds', () => {
    const c = calendar(file(`${LECTURE}\n${MOVED}`))
    expect(starts(c, '2026-10-01', '2026-12-31')).toEqual([
      '2026-10-19T08:00:00.000Z', // summer time
      '2026-10-26T09:00:00.000Z',
      '2026-11-10T13:00:00.000Z', // moved; 2 Nov is left out
      '2026-11-16T09:00:00.000Z',
      '2026-11-23T09:00:00.000Z',
      '2026-11-30T09:00:00.000Z',
    ])
    expect(icsEvents(c, '2026-11-10', '2026-11-11').map((e) => e.title)).toEqual(['Physics (moved)'])
    const [first] = icsEvents(c, '2026-10-18', '2026-10-20')
    expect(first).toMatchObject({ title: 'Physics', location: 'Room 5, Main building', notes: 'Bring the\nscript', link: 'https://uni.example/course', calendar: 'Uni', color: '#1BADF8' })
    expect(first.endMs - first.startMs).toBe(90 * 60_000)
  })

  it('a cancelled round hides the planned one', () => {
    const c = calendar(file(`${LECTURE}\n${event('UID:LECTURE-1\nRECURRENCE-ID:20261116T090000Z\nSTATUS:CANCELLED\nDTSTART;TZID=Europe/Berlin:20261116T100000')}`))
    expect(starts(c, '2026-11-15', '2026-11-18')).toEqual([])
  })

  it('all-day events keep their days in every time zone', () => {
    const c = calendar(file(`${event('UID:a\nSUMMARY:Trip\nDTSTART;VALUE=DATE:20261224\nDTEND;VALUE=DATE:20261227')}\n${event('UID:b\nSUMMARY:Birthday\nDTSTART;VALUE=DATE:20000101\nRRULE:FREQ=YEARLY')}`))
    const found = icsEvents(c, '2026-12-26', '2027-01-05')
    expect(found.map((e) => [e.title, e.time, e.days])).toEqual([
      ['Trip', null, ['2026-12-24', '2026-12-25', '2026-12-26']],
      ['Birthday', null, ['2027-01-01']],
    ])
  })

  it('times: UTC, no zone (local), and a zone the file does not define', () => {
    const c = calendar(file([event('UID:u\nDTSTART:20260701T120000Z'), event('UID:l\nDTSTART:20260702T120000'), event('UID:z\nDTSTART;TZID=America/New_York:20260703T120000')].join('\n'), ''))
    const by = Object.fromEntries(icsEvents(c, '2026-06-01', '2026-07-31').map((e) => [e.id.split('/')[1], e]))
    expect(new Date(by.u.startMs).toISOString()).toBe('2026-07-01T12:00:00.000Z')
    expect(new Date(by.l.startMs).getHours()).toBe(12)
    expect(new Date(by.z.startMs).toISOString()).toBe('2026-07-03T16:00:00.000Z')
    expect(by.u.title).toBe('(No title)')
  })

  it('years of events and daily habits stay quick (building every round took minutes)', () => {
    const many = Array.from({ length: 2000 }, (_, i) => event(`UID:n${i}\nSUMMARY:Old\nDTSTART;TZID=Europe/Berlin:2016${String(1 + (i % 12)).padStart(2, '0')}10T170000`))
    const daily = Array.from({ length: 100 }, (_, i) => event(`UID:d${i}\nSUMMARY:Habit\nDTSTART;TZID=Europe/Berlin:20150105T080000\nRRULE:FREQ=DAILY${i < 2 ? '' : ';UNTIL=20250101T000000Z'}`))
    const c = calendar(file([...many, ...daily].join('\n')))
    expect(icsEvents(c, '2026-12-28', '2026-12-28')).toHaveLength(2)
    // Paging back finds the earlier rounds again.
    expect(icsEvents(c, '2015-01-10', '2015-01-10')).toHaveLength(100)
  }, 5000)

  it("leaves out Hourwood's own tasks", () => {
    const task = sanitizeTask({ id: 't', name: 'Essay', dueDate: new Date().toISOString() })
    expect(readIcs(buildIcs([task]), 'hourwood.ics')).toMatchObject({ ok: false, error: expect.stringContaining('no events') })
  })

  it('says so when it is not a calendar, and survives damaged events and endless rules', () => {
    for (const bad of ['', '{"a":1}', 'BEGIN:VCALENDAR', '<html>']) expect(readIcs(bad, 'x.ics').ok).toBe(false)
    const today = localDayKey(new Date())
    const c = calendar(file([event('UID:never\nDTSTART:20200101T100000Z\nRRULE:FREQ=YEARLY;BYMONTH=2;BYMONTHDAY=30'), event('UID:fast\nDTSTART:20000101T100000Z\nRRULE:FREQ=SECONDLY'), event('UID:odd\nDTSTART:tomorrow'), event(`UID:fine\nSUMMARY:Fine\nDTSTART;VALUE=DATE:${today.replaceAll('-', '')}`)].join('\n')))
    expect(icsEvents(c, today, today).map((e) => e.title)).toEqual(['Fine'])
  })
})
