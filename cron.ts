// 五段式数字 Cron，按设备本地时间匹配。
export const DEFAULT_CRON = '0 */2 * * *'

// 仅在能保持均匀间隔时转换旧设置。90 分钟等间隔继续按旧逻辑运行。
export function migrateRefresh(value: number | string): string | number {
  if (typeof value === 'string') return value.trim() || DEFAULT_CRON
  if (!Number.isInteger(value) || value < 15 || value > 1440) return DEFAULT_CRON
  if (value === 1440) return '0 0 * * *'
  if (value === 60) return '0 * * * *'
  if (60 % value === 0) return '*/' + value + ' * * * *'
  if (value % 60 === 0 && 1440 % value === 0) return '0 */' + value / 60 + ' * * *'
  return value
}

function field(text: string, min: number, max: number, label: string) {
  const values = new Set<number>()
  for (const part of text.split(',')) {
    const match = /^(\*|\d+)(?:-(\d+))?(?:\/(\d+))?$/.exec(part)
    if (!match || (match[1] === '*' && match[2]) || (match[3] && match[1] !== '*' && !match[2])) {
      throw new Error(label + '格式有误，请使用数字、*、列表、范围或步长。')
    }
    const all = match[1] === '*'
    const start = all ? min : Number(match[1])
    const end = all ? max : Number(match[2] ?? match[1])
    const step = Number(match[3] ?? 1)
    if (start < min || end > max || start > end) throw new Error(label + '范围为 ' + min + '–' + max + '，请按升序填写。')
    if (step < 1 || step > max - min + 1) throw new Error(label + '步长需为 1–' + (max - min + 1) + '。')
    for (let i = start; i <= end; i += step) values.add(i)
  }
  return values
}

export function nextCron(expression: string, now = new Date()): Date {
  const parts = expression.trim().split(/\s+/)
  if (parts.length !== 5) throw new Error('请填写五段：分 时 日 月 星期。')
  const minutes = field(parts[0], 0, 59, '分钟')
  const hours = field(parts[1], 0, 23, '小时')
  const dates = field(parts[2], 1, 31, '日')
  const months = field(parts[3], 1, 12, '月')
  const weekdays = field(parts[4], 0, 7, '星期')
  if (weekdays.has(7)) weekdays.add(0)
  const either = !parts[2].startsWith('*') && !parts[4].startsWith('*')
  const first = Math.floor(now.getTime() / 60000) * 60000 + 60000
  const day = new Date(first)
  day.setHours(0, 0, 0, 0)
  // 跨越非闰世纪时，两次 2 月 29 日最多间隔八年。
  const lastYear = day.getFullYear() + 8
  while (day.getFullYear() <= lastYear) {
    const date = dates.has(day.getDate()), weekday = weekdays.has(day.getDay())
    const matches = months.has(day.getMonth() + 1) && (either ? date || weekday : date && weekday)
    const start = Math.max(first, day.getTime())
    day.setHours(24, 0, 0, 0)
    if (!matches) continue
    // 只扫描匹配日期的真实分钟，夏令时跳过或重复的时刻也按本地钟表匹配。
    for (let time = start; time < day.getTime(); time += 60000) {
      const at = new Date(time)
      if (hours.has(at.getHours()) && minutes.has(at.getMinutes())) return at
    }
  }
  throw new Error('找不到匹配的日期，请检查月份和日期。')
}

export function nextRefresh(refresh: string | number, now = new Date()): Date {
  if (typeof refresh === 'number') return new Date(now.getTime() + refresh * 60000)
  try {
    return nextCron(refresh, now)
  } catch {
    // 旧存储或损坏的设置不应阻止小组件显示。
    return nextCron(DEFAULT_CRON, now)
  }
}
