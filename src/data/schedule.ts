/**
 * Расписание выхода серий (данные со страницы ani-heart.com/schedule).
 * Время — по часовому поясу пользователя, как и на сайте.
 */

export interface ScheduleEntry {
  /** ISO-дата выхода серии */
  date: string;
  /** Время выхода, ЧЧ:ММ */
  time: string;
  slug: string;
  episode: number;
  total?: number;
  /** Серия уже вышла на момент снятия данных */
  released: boolean;
}

export const schedule: ScheduleEntry[] = [
  { date: '2026-12-24', time: '04:30', slug: 'vosstavshiy-protiv-neba-2', episode: 39, total: 52, released: true },
  { date: '2026-12-24', time: '05:00', slug: 'otvaga-mecha-sredi-snegov', episode: 5, total: 26, released: true },
  { date: '2026-12-24', time: '05:00', slug: 'stranniki-duhovnogo-mira', episode: 18, total: 24, released: true },
  { date: '2026-12-24', time: '12:56', slug: 'ledyanaya-stena-tv-2', episode: 13, total: 13, released: false },
  { date: '2026-12-24', time: '13:00', slug: 'puteshestvie-na-poezde', episode: 12, total: 12, released: false },
  { date: '2026-12-24', time: '13:26', slug: 'kak-obmanut-sistemu', episode: 26, total: 26, released: false },
  { date: '2026-12-24', time: '14:28', slug: 'volshebnik-ledyanogo-klinka-pravit-mirom-2', episode: 12, total: 12, released: false },

  { date: '2026-12-25', time: '11:30', slug: 'nekiy-aytem-temnoy-storony', episode: 11, total: 11, released: false },
  { date: '2026-12-25', time: '12:30', slug: 'svadba-svetlyachkov', episode: 12, total: 12, released: false },

  { date: '2026-12-26', time: '21:00', slug: 'prizrak-vstrechaet-gyaru', episode: 14, total: 14, released: false },
  { date: '2026-12-26', time: '22:30', slug: 'serzhant-keroro-2026', episode: 13, released: false },
  { date: '2026-12-26', time: '06:30', slug: 'maska-vermilona', episode: 12, total: 12, released: false },
  { date: '2026-12-26', time: '07:25', slug: 'sem-rycarey-korolevstva-marrone', episode: 13, total: 20, released: false },
  { date: '2026-12-26', time: '12:00', slug: 'chernyy-klever-tv-2', episode: 13, total: 13, released: false },
  { date: '2026-12-26', time: '12:30', slug: 'v-poiskah-zombi', episode: 12, total: 12, released: false },

  { date: '2026-12-27', time: '21:00', slug: 'kopen', episode: 90, released: false },
  { date: '2026-12-27', time: '06:00', slug: 'operaciya-semeyka-edzakura-tv-2-chast-2', episode: 12, total: 12, released: false },
  { date: '2026-12-27', time: '06:30', slug: 'put-asa-tv-4-chast-2', episode: 12, total: 12, released: false },

  { date: '2026-12-29', time: '12:00', slug: 'duh-bitvy-perezapusk-nebesa-izolirovannogo-mira', episode: 12, total: 12, released: false },
  { date: '2026-12-29', time: '12:30', slug: 'fantazii-rechnyh-zavodey', episode: 13, total: 23, released: false },
];

const WEEKDAYS = ['воскресенье', 'понедельник', 'вторник', 'среда', 'четверг', 'пятница', 'суббота'];
const MONTHS = [
  'января', 'февраля', 'марта', 'апреля', 'мая', 'июня',
  'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря',
];

const toISO = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(
    date.getDate(),
  ).padStart(2, '0')}`;

export const dayKey = (date: Date) => toISO(date);

export function addDays(date: Date, days: number): Date {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}

/** «Сегодня, четверг, 24 декабря» / «Суббота, 26 декабря» */
export function dayLabel(date: Date, today = new Date()): string {
  const diff = Math.round(
    (new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime() -
      new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime()) /
      86_400_000,
  );
  const weekday = WEEKDAYS[date.getDay()];
  const pretty = `${weekday}, ${date.getDate()} ${MONTHS[date.getMonth()]}`;
  if (diff === 0) return `Сегодня, ${pretty}`;
  if (diff === 1) return `Завтра, ${pretty}`;
  if (diff === -1) return `Вчера, ${pretty}`;
  return pretty.charAt(0).toUpperCase() + pretty.slice(1);
}

export function entriesFor(date: Date): ScheduleEntry[] {
  return schedule
    .filter((entry) => entry.date === toISO(date))
    .sort((a, b) => a.time.localeCompare(b.time));
}

/** Дни расписания начиная с сегодняшнего */
export function scheduleDays(today = new Date()): { date: Date; entries: ScheduleEntry[] }[] {
  const keys = Array.from(new Set(schedule.map((entry) => entry.date))).sort();
  const todayKey = toISO(today);
  const upcoming = keys.filter((key) => key >= todayKey);
  const chosen = (upcoming.length ? upcoming : keys).slice(0, 7);
  return chosen.map((key) => {
    const [year, month, day] = key.split('-').map(Number);
    return {
      date: new Date(year, month - 1, day),
      entries: schedule
        .filter((entry) => entry.date === key)
        .sort((a, b) => a.time.localeCompare(b.time)),
    };
  });
}

export const todayEntries = (today = new Date()) => entriesFor(today);
