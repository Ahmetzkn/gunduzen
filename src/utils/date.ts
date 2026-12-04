import { TimeSlot } from '@/types/models';

const TURKISH_MONTHS = [
  'Ocak',
  'Şubat',
  'Mart',
  'Nisan',
  'Mayıs',
  'Haziran',
  'Temmuz',
  'Ağustos',
  'Eylül',
  'Ekim',
  'Kasım',
  'Aralık',
];

const TURKISH_WEEKDAYS = [
  'Pazar',
  'Pazartesi',
  'Salı',
  'Çarşamba',
  'Perşembe',
  'Cuma',
  'Cumartesi',
];

const TURKISH_WEEKDAYS_SHORT = ['Paz', 'Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt'];

/** Ordered Monday -> Sunday for UI weekday pills */
export const WEEKDAY_PILLS: Array<{ day: number; short: string; full: string }> = [
  { day: 1, short: 'Pzt', full: 'Pazartesi' },
  { day: 2, short: 'Sal', full: 'Salı' },
  { day: 3, short: 'Çar', full: 'Çarşamba' },
  { day: 4, short: 'Per', full: 'Perşembe' },
  { day: 5, short: 'Cum', full: 'Cuma' },
  { day: 6, short: 'Cmt', full: 'Cumartesi' },
  { day: 0, short: 'Paz', full: 'Pazar' },
];

export function toDateStr(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getTodayStr(): string {
  return toDateStr(new Date());
}

export function parseDateStr(dateStr: string): Date {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1, 12, 0, 0);
}

export function addDays(dateStr: string, offset: number): string {
  const d = parseDateStr(dateStr);
  d.setDate(d.getDate() + offset);
  return toDateStr(d);
}

export function getWeekdayIndex(dateStr: string): number {
  return parseDateStr(dateStr).getDay();
}

export function getFullWeekday(dateStr: string): string {
  return TURKISH_WEEKDAYS[parseDateStr(dateStr).getDay()];
}

export function formatTurkishDate(dateStr: string): string {
  const d = parseDateStr(dateStr);
  return `${d.getDate()} ${TURKISH_MONTHS[d.getMonth()]}, ${TURKISH_WEEKDAYS[d.getDay()]}`;
}

export function formatShortDate(dateStr: string): string {
  const d = parseDateStr(dateStr);
  return `${d.getDate()} ${TURKISH_MONTHS[d.getMonth()].slice(0, 3)}`;
}

export function getShortWeekday(dateStr: string): string {
  const d = parseDateStr(dateStr);
  return TURKISH_WEEKDAYS_SHORT[d.getDay()];
}

export function getRelativeDateLabel(dateStr: string): string {
  const today = getTodayStr();
  if (dateStr === today) return 'Bugün';
  if (dateStr === addDays(today, -1)) return 'Dün';
  if (dateStr === addDays(today, 1)) return 'Yarın';
  return formatShortDate(dateStr);
}

export function getDateRangeEndingAt(endDateStr: string, days: number): string[] {
  const result: string[] = [];
  for (let i = days - 1; i >= 0; i--) {
    result.push(addDays(endDateStr, -i));
  }
  return result;
}

export function formatTime(hour: number, minute: number): string {
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}

export const TIME_SLOT_META: Record<
  TimeSlot,
  { label: string; order: number; hint: string }
> = {
  sabah: { label: 'Sabah', order: 1, hint: '06:00 - 12:00' },
  ogle: { label: 'Öğle', order: 2, hint: '12:00 - 17:00' },
  aksam: { label: 'Akşam', order: 3, hint: '17:00 - 21:00' },
  gece: { label: 'Gece', order: 4, hint: '21:00+' },
  esnek: { label: 'Gün İçi', order: 5, hint: 'Esnek saat' },
};

export const TIME_SLOT_LIST: TimeSlot[] = ['sabah', 'ogle', 'aksam', 'gece', 'esnek'];
