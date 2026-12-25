import { addDays, isoDate, type Repeat } from './dates.ts'

/** Finds a date or time written in a task title, such as "Call mum tomorrow at 6pm" or "Trash every Monday". */

const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday']
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']

const month =
  '(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)'
const day = [
  `every\\s+(?:day|weekday|week|month|year|${WEEKDAYS.join('|')}|mon|tues?|wed|thu(?:rs?)?|fri|sat|sun)`,
  'today|tonight|tomorrow|tmrw?',
  `(?:(?:next|this)\\s+)?(?:${WEEKDAYS.join('|')}|mon|tues?|wed|thu(?:rs?)?|fri)`,
  '(?:next|this|on)\\s+(?:sat|sun)', // alone, these are ordinary words
  'in\\s+(?:\\d{1,3}|an?)\\s+(?:day|week)s?',
  `${month}\\s+\\d{1,2}(?:st|nd|rd|th)?(?:,?\\s+20\\d{2})?`,
  `\\d{1,2}(?:st|nd|rd|th)?\\s+(?:of\\s+)?${month}(?:,?\\s+20\\d{2})?`,
].join('|')
const time = '(?:(?:at\\s+|@\\s*)?(?:noon|\\d{1,2}(?:[:.]\\d{2})?\\s*[ap]m|\\d{1,2}:\\d{2})|(?:at\\s+|@\\s*)\\d{1,2})'
const PHRASE = new RegExp(
  `(?<![\\w'’-])(?:(?:by|due|on)\\s+)*(?:(?<day>${day})(?:[\\s,]+(?<time>${time}))?|(?<time2>${time})(?:[\\s,]+(?:on\\s+)?(?<day2>${day}))?)(?![\\w'’:-])`,
  'gi',
)

function readDay(text: string, now: Date): string | undefined {
  if (text === 'today' || text === 'tonight') return isoDate(now)
  if (text.startsWith('tom') || text.startsWith('tm')) return isoDate(addDays(now, 1))

  const span = /^in\s+(\d+|an?)\s+(day|week)/.exec(text)
  if (span) return isoDate(addDays(now, (Number(span[1]) || (span[1]!.startsWith('a') ? 1 : 0)) * (span[2] === 'week' ? 7 : 1)))

  const typedYear = Number(/20\d{2}$/.exec(text)?.[0])
  const number = /\d+/.exec(text)
  if (number) {
    const monthIndex = MONTHS.indexOf(/[a-z]{3,}/.exec(text.replace(/\d+(?:st|nd|rd|th)?/, ''))![0].slice(0, 3))
    if (typedYear) {
      const date = new Date(typedYear, monthIndex, Number(number[0]))
      return date.getMonth() === monthIndex ? isoDate(date) : undefined
    }
    // This year, or a later one if that day has passed or doesn't exist (February 29).
    for (let year = now.getFullYear(); year <= now.getFullYear() + 8; year++) {
      const date = new Date(year, monthIndex, Number(number[0]))
      if (date.getMonth() === monthIndex && date >= addDays(now, 0)) return isoDate(date)
    }
    return undefined
  }

  const weekday = WEEKDAYS.findIndex((name) => name.startsWith(text.split(/\s+/).at(-1)!.slice(0, 3)))
  if (text.startsWith('next')) {
    // The one in the next Monday-to-Sunday week.
    const toMonday = 7 - ((now.getDay() + 6) % 7)
    return isoDate(addDays(now, toMonday + ((weekday + 6) % 7)))
  }
  return isoDate(addDays(now, (weekday - now.getDay() + 7) % 7 || 7))
}

function readTime(text: string, tonight: boolean): string | undefined {
  if (text.endsWith('noon')) return '12:00'
  const [, hourText, minuteText = '00', half] = /(\d+)(?:[:.](\d+))?\s*([ap]m)?$/.exec(text)!
  let hour = Number(hourText)
  if (Number(minuteText) > 59 || hour > 23 || (half && (hour < 1 || hour > 12))) return undefined
  if (half) hour = (hour % 12) + (half === 'pm' ? 12 : 0)
  // "at 6" means the evening and "at 9" the morning, unless it is tonight.
  else if (hour > 0 && !hourText!.startsWith('0') && hour < (tonight ? 12 : 8)) hour += 12
  return `${String(hour).padStart(2, '0')}:${minuteText}`
}

/** The first date of "every …". A day of the week may be today; the others start on the chosen date. */
function readRepeat(text: string, chosenDate: string, time: string | null, now: Date): [string, Repeat] {
  const unit = text.split(/\s+/)[1]!
  const first = time ? new Date(`${nextDateFor(time, now)}T00:00`) : addDays(now, 0)
  if (unit === 'weekday') {
    const day = first.getDay()
    return [isoDate(addDays(first, day === 6 ? 2 : day === 0 ? 1 : 0)), 'weekdays']
  }
  const units: Record<string, Repeat> = { day: 'daily', week: 'weekly', month: 'monthly', year: 'yearly' }
  if (units[unit]) return [chosenDate || isoDate(first), units[unit]]
  const weekday = WEEKDAYS.findIndex((name) => name.startsWith(unit.slice(0, 3)))
  return [isoDate(addDays(first, (weekday - first.getDay() + 7) % 7)), 'weekly']
}

/** The next day on which this time is still to come. */
export function nextDateFor(due_time: string, now: Date) {
  const nowTime = now.toTimeString().slice(0, 5)
  return isoDate(addDays(now, due_time > nowTime ? 0 : 1))
}

export type TypedDate = { phrase: string; title: string; due_on: string; due_time: string | null; repeat: Repeat | null }

/** `chosenDate` is used when only a time was typed. */
export function readTypedDate(text: string, chosenDate: string, now: Date): TypedDate | undefined {
  // The last phrase wins: "Review Monday notes by Friday" is due on Friday.
  for (const match of [...text.matchAll(PHRASE)].reverse()) {
    const phrase = match[0]
    const dayText = (match.groups!.day ?? match.groups!.day2)?.toLowerCase()
    const timeText = (match.groups!.time ?? match.groups!.time2)?.toLowerCase()
    // "at 5" alone could be an address, so without a day it must look like a time.
    if (!dayText && !/[ap]m$|:|noon$/.test(timeText!)) continue

    const due_time = timeText ? readTime(timeText, dayText === 'tonight') : null
    if (due_time === undefined) continue
    const [first, repeat] = dayText?.startsWith('every')
      ? readRepeat(dayText, chosenDate, due_time, now)
      : [undefined, null]
    const due_on = first ?? (dayText ? readDay(dayText, now) : chosenDate || nextDateFor(due_time!, now))
    if (!due_on) continue

    const title = (text.slice(0, match.index) + ' ' + text.slice(match.index + phrase.length))
      .replace(/\s+/g, ' ')
      .replace(/^[\s,:-]+|[\s,:-]+$/g, '')
      .replace(/ ([,.!?])/g, '$1')
    if (!/[\p{L}\p{N}]/u.test(title)) continue
    return { phrase, title, due_on, due_time, repeat }
  }
  return undefined
}
