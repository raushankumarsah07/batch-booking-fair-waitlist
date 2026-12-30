// IST is UTC+05:30 all year. All internal instants are UTC epoch milliseconds.
export const DAY = 86_400_000
const offset = 330 * 60_000

export class InputError extends Error {}

export function instant(value) {
  if (
    typeof value !== 'string' ||
    !/^\d{4}-\d\d-\d\dT\d\d:\d\d(:\d\d(\.\d{1,3})?)?(Z|[+-]\d\d:\d\d)$/.test(value) ||
    !Number.isFinite(Date.parse(value)) ||
    !/^(19|20|21)\d\d/.test(value)
  ) {
    throw new InputError('Use an ISO date and time with a time zone.')
  }
  return Date.parse(value)
}

export const iso = (ms) => new Date(ms + offset).toISOString().replace(/(\.000)?Z$/, '+05:30')
export const monthOf = (ms) => iso(ms).slice(0, 7)
export const startOfMonth = (month) => Date.parse(month + '-01T00:00:00+05:30')

export function nextFeeCheck(after) {
  const local = new Date(after + offset)
  const month = local.getUTCMonth() + Number(local.getUTCDate() >= 8)
  return Date.UTC(local.getUTCFullYear(), month, 8) - offset
}
