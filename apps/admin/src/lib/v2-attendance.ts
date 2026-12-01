import { writable } from 'svelte/store';
import { calendarBounds, todayIso, validDate, type CalendarPeriod } from '$lib/calendar-period';

export type V2ServiceDay = 'sunday' | 'mid-week' | 'friday';
export type V2AttendanceKind = 'service' | 'word-digest' | 'midweek-bible-study';
export type WordDigestClass =
  'first-timers' | 'experience' | 'assimilation' | 'assurance' | 'doctrine' | 'growth';
export type MidweekChannel =
  'in-person-english' | 'in-person-akan' | 'gadels' | 'online' | 'home-location';

export type V2AttendanceEntry = {
  attendeeIds: string[];
  date: string;
  facilitator: string;
  headcount: number;
  id: string;
  kind: V2AttendanceKind;
  midweekChannel: MidweekChannel | null;
  note: string;
  serviceDay: V2ServiceDay;
  serviceName: string;
  venue: string;
  wordDigestClass: WordDigestClass | null;
};

export type NewV2AttendanceInput = Omit<V2AttendanceEntry, 'id'>;

export const v2ServiceDays: { label: string; value: V2ServiceDay }[] = [
  { label: 'Sunday service', value: 'sunday' },
  { label: 'Mid-Week service', value: 'mid-week' },
  { label: 'Friday service', value: 'friday' }
];

export const v2AttendanceKinds: { label: string; value: V2AttendanceKind }[] = [
  { label: 'Service attendance', value: 'service' },
  { label: 'Word Digest class', value: 'word-digest' },
  { label: 'Mid-Week Bible study', value: 'midweek-bible-study' }
];

export const wordDigestClasses: { label: string; value: WordDigestClass }[] = [
  { label: 'First Timers', value: 'first-timers' },
  { label: 'Experience', value: 'experience' },
  { label: 'Assimilation', value: 'assimilation' },
  { label: 'Assurance', value: 'assurance' },
  { label: 'Doctrine', value: 'doctrine' },
  { label: 'Growth', value: 'growth' }
];

export const midweekChannels: { label: string; value: MidweekChannel }[] = [
  { label: 'In-person English', value: 'in-person-english' },
  { label: 'In-person Akan', value: 'in-person-akan' },
  { label: 'Kids / Gadels', value: 'gadels' },
  { label: 'Online', value: 'online' },
  { label: 'Home / branch location', value: 'home-location' }
];

export const suggestedAttendanceNames: Record<V2ServiceDay, string[]> = {
  sunday: ['First service English', 'First service Akan', 'Second service'],
  'mid-week': ['Wednesday Bible Study'],
  friday: ['Friday Prayer Service']
};

export function v2ServiceDayLabel(day: V2ServiceDay): string {
  return v2ServiceDays.find((item) => item.value === day)?.label ?? 'Sunday service';
}

export function v2AttendanceKindLabel(kind: V2AttendanceKind): string {
  return v2AttendanceKinds.find((item) => item.value === kind)?.label ?? 'Service attendance';
}

export function wordDigestClassLabel(value: WordDigestClass | null): string {
  if (!value) return '';

  return wordDigestClasses.find((item) => item.value === value)?.label ?? '';
}

export function midweekChannelLabel(value: MidweekChannel | null): string {
  if (!value) return '';

  return midweekChannels.find((item) => item.value === value)?.label ?? '';
}

export function effectiveAttendanceCount(
  entry: Pick<V2AttendanceEntry, 'attendeeIds' | 'headcount'>
): number {
  return Math.max(entry.headcount, entry.attendeeIds.length);
}

function mostRecentWeekday(targetWeekday: number, today = todayIso()): string {
  const date = new Date(`${today}T12:00:00Z`);
  const diff = (date.getUTCDay() - targetWeekday + 7) % 7;

  date.setUTCDate(date.getUTCDate() - diff);

  return date.toISOString().slice(0, 10);
}

export function createSampleV2Attendance(today = todayIso()): V2AttendanceEntry[] {
  const sunday = mostRecentWeekday(0, today);
  const wednesday = mostRecentWeekday(3, today);
  const friday = mostRecentWeekday(5, today);

  return [
    {
      id: 'v2-att-1',
      date: sunday,
      serviceDay: 'sunday',
      kind: 'service',
      serviceName: 'First service English',
      venue: 'Main auditorium',
      wordDigestClass: null,
      facilitator: '',
      midweekChannel: null,
      attendeeIds: [],
      headcount: 215,
      note: 'Morning English service.'
    },
    {
      id: 'v2-att-2',
      date: sunday,
      serviceDay: 'sunday',
      kind: 'service',
      serviceName: 'First service Akan',
      venue: 'Akan hall',
      wordDigestClass: null,
      facilitator: '',
      midweekChannel: null,
      attendeeIds: [],
      headcount: 148,
      note: 'Concurrent Akan service.'
    },
    {
      id: 'v2-att-3',
      date: sunday,
      serviceDay: 'sunday',
      kind: 'service',
      serviceName: 'Second service',
      venue: 'Main auditorium',
      wordDigestClass: null,
      facilitator: '',
      midweekChannel: null,
      attendeeIds: [],
      headcount: 184,
      note: 'Mid-morning second service.'
    },
    {
      id: 'v2-att-4',
      date: sunday,
      serviceDay: 'sunday',
      kind: 'word-digest',
      serviceName: 'First service English',
      venue: 'Room 1',
      wordDigestClass: 'first-timers',
      facilitator: 'Ama Owusu',
      midweekChannel: null,
      attendeeIds: [],
      headcount: 14,
      note: 'New visitors orientation.'
    },
    {
      id: 'v2-att-5',
      date: sunday,
      serviceDay: 'sunday',
      kind: 'word-digest',
      serviceName: 'First service English',
      venue: 'Room 2',
      wordDigestClass: 'experience',
      facilitator: 'Kojo Mensah',
      midweekChannel: null,
      attendeeIds: [],
      headcount: 22,
      note: ''
    },
    {
      id: 'v2-att-6',
      date: sunday,
      serviceDay: 'sunday',
      kind: 'word-digest',
      serviceName: 'First service Akan',
      venue: 'Akan class 1',
      wordDigestClass: 'assimilation',
      facilitator: 'Abena Boateng',
      midweekChannel: null,
      attendeeIds: [],
      headcount: 19,
      note: ''
    },
    {
      id: 'v2-att-7',
      date: sunday,
      serviceDay: 'sunday',
      kind: 'word-digest',
      serviceName: 'Second service',
      venue: 'Room 3',
      wordDigestClass: 'assurance',
      facilitator: 'Kwame Nkrumah',
      midweekChannel: null,
      attendeeIds: [],
      headcount: 17,
      note: ''
    },
    {
      id: 'v2-att-8',
      date: sunday,
      serviceDay: 'sunday',
      kind: 'word-digest',
      serviceName: 'Second service',
      venue: 'Room 4',
      wordDigestClass: 'doctrine',
      facilitator: 'Efua Asante',
      midweekChannel: null,
      attendeeIds: [],
      headcount: 25,
      note: ''
    },
    {
      id: 'v2-att-9',
      date: sunday,
      serviceDay: 'sunday',
      kind: 'word-digest',
      serviceName: 'Second service',
      venue: 'Room 5',
      wordDigestClass: 'growth',
      facilitator: 'Yaw Osei',
      midweekChannel: null,
      attendeeIds: [],
      headcount: 28,
      note: ''
    },
    {
      id: 'v2-att-10',
      date: wednesday,
      serviceDay: 'mid-week',
      kind: 'midweek-bible-study',
      serviceName: 'Wednesday Bible Study',
      venue: 'Main auditorium',
      wordDigestClass: null,
      facilitator: '',
      midweekChannel: 'in-person-english',
      attendeeIds: [],
      headcount: 68,
      note: ''
    },
    {
      id: 'v2-att-11',
      date: wednesday,
      serviceDay: 'mid-week',
      kind: 'midweek-bible-study',
      serviceName: 'Wednesday Bible Study',
      venue: 'Akan hall',
      wordDigestClass: null,
      facilitator: '',
      midweekChannel: 'in-person-akan',
      attendeeIds: [],
      headcount: 42,
      note: ''
    },
    {
      id: 'v2-att-12',
      date: wednesday,
      serviceDay: 'mid-week',
      kind: 'midweek-bible-study',
      serviceName: 'Wednesday Bible Study',
      venue: 'Gadels room',
      wordDigestClass: null,
      facilitator: '',
      midweekChannel: 'gadels',
      attendeeIds: [],
      headcount: 24,
      note: 'Children session.'
    },
    {
      id: 'v2-att-13',
      date: wednesday,
      serviceDay: 'mid-week',
      kind: 'midweek-bible-study',
      serviceName: 'Wednesday Bible Study',
      venue: 'Online stream',
      wordDigestClass: null,
      facilitator: '',
      midweekChannel: 'online',
      attendeeIds: [],
      headcount: 35,
      note: ''
    },
    {
      id: 'v2-att-14',
      date: wednesday,
      serviceDay: 'mid-week',
      kind: 'midweek-bible-study',
      serviceName: 'Wednesday Bible Study',
      venue: 'East Legon Home Cell',
      wordDigestClass: null,
      facilitator: '',
      midweekChannel: 'home-location',
      attendeeIds: [],
      headcount: 16,
      note: 'Home Bible study.'
    },
    {
      id: 'v2-att-15',
      date: friday,
      serviceDay: 'friday',
      kind: 'service',
      serviceName: 'Friday Prayer Service',
      venue: 'Main auditorium',
      wordDigestClass: null,
      facilitator: '',
      midweekChannel: null,
      attendeeIds: [],
      headcount: 96,
      note: 'Evening prayer.'
    }
  ];
}

export const v2AttendanceEntries = writable<V2AttendanceEntry[]>(createSampleV2Attendance());

function clampDateToCurrentMonth(candidateIso: string, today: string): string {
  const monthPrefix = today.slice(0, 7);

  return candidateIso.startsWith(monthPrefix) ? candidateIso : today;
}

function monthDayIso(today: string, monthOffset: number, dayOfMonth: number): string {
  const [year, month] = today.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1 + monthOffset, 1, 12));
  const lastDay = new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0, 12)
  ).getUTCDate();

  date.setUTCDate(Math.min(dayOfMonth, lastDay));

  return date.toISOString().slice(0, 10);
}

export function createCurrentV2Attendance(today = todayIso()): V2AttendanceEntry[] {
  const currentSunday = clampDateToCurrentMonth(mostRecentWeekday(0, today), today);
  const currentWednesday = clampDateToCurrentMonth(mostRecentWeekday(3, today), today);
  const currentFriday = clampDateToCurrentMonth(mostRecentWeekday(5, today), today);
  const prevSunday = monthDayIso(today, -1, 29);
  const prevWednesday = monthDayIso(today, -1, 25);
  const prevFriday = monthDayIso(today, -1, 27);

  const currentEntries = createSampleV2Attendance(today).map((entry, index) => {
    const date =
      entry.serviceDay === 'sunday'
        ? currentSunday
        : entry.serviceDay === 'mid-week'
          ? currentWednesday
          : currentFriday;

    return {
      ...entry,
      id: `v2-current-att-${index + 1}`,
      date
    };
  });

  const previousEntries: V2AttendanceEntry[] = [
    {
      id: 'v2-prev-att-1',
      date: prevSunday,
      serviceDay: 'sunday',
      kind: 'service',
      serviceName: 'First service English',
      venue: 'Main auditorium',
      wordDigestClass: null,
      facilitator: '',
      midweekChannel: null,
      attendeeIds: [],
      headcount: 204,
      note: 'Morning English service.'
    },
    {
      id: 'v2-prev-att-2',
      date: prevSunday,
      serviceDay: 'sunday',
      kind: 'word-digest',
      serviceName: 'Second service',
      venue: 'Room 2',
      wordDigestClass: 'experience',
      facilitator: 'Kwame Boateng',
      midweekChannel: null,
      attendeeIds: [],
      headcount: 19,
      note: 'Sunday Word Digest session.'
    },
    {
      id: 'v2-prev-att-3',
      date: prevWednesday,
      serviceDay: 'mid-week',
      kind: 'midweek-bible-study',
      serviceName: 'Wednesday Bible Study',
      venue: 'Main auditorium',
      wordDigestClass: null,
      facilitator: '',
      midweekChannel: 'in-person-english',
      attendeeIds: [],
      headcount: 64,
      note: 'Mid-week teaching.'
    },
    {
      id: 'v2-prev-att-4',
      date: prevFriday,
      serviceDay: 'friday',
      kind: 'service',
      serviceName: 'Friday Prayer Service',
      venue: 'Main auditorium',
      wordDigestClass: null,
      facilitator: '',
      midweekChannel: null,
      attendeeIds: [],
      headcount: 89,
      note: 'Evening prayer.'
    }
  ];

  return [...currentEntries, ...previousEntries];
}

export function ensureCurrentV2Attendance(today = todayIso()): void {
  const bounds = calendarBounds('month', today);

  v2AttendanceEntries.update((entries) => {
    const hasCurrentMonth = entries.some(
      (entry) => entry.date >= bounds.start && entry.date <= bounds.end
    );

    if (hasCurrentMonth) return entries;

    const onlyDefaultSamples = entries.every((entry) => entry.id.startsWith('v2-att-'));

    return onlyDefaultSamples
      ? createCurrentV2Attendance(today)
      : [...createCurrentV2Attendance(today), ...entries];
  });
}

export function addV2AttendanceEntry(
  input: NewV2AttendanceInput,
  today = todayIso()
): V2AttendanceEntry {
  const serviceName = input.serviceName.trim().replace(/\s+/g, ' ');
  const venue = input.venue.trim().replace(/\s+/g, ' ');
  const facilitator = input.facilitator.trim().replace(/\s+/g, ' ');
  const note = input.note.trim();

  if (!validDate(input.date)) {
    throw new Error('Enter a valid service date.');
  }

  if (input.date > today) {
    throw new Error('Recorded attendance cannot have a future date.');
  }

  if (!serviceName || serviceName.length > 80) {
    throw new Error('Enter a service or event name between 1 and 80 characters.');
  }

  if (input.kind === 'word-digest') {
    if (!input.wordDigestClass) {
      throw new Error('Choose a Word Digest class.');
    }
    if (!facilitator) {
      throw new Error('Enter the facilitator name for this Word Digest class.');
    }
  }

  if (input.kind === 'midweek-bible-study' && !input.midweekChannel) {
    throw new Error('Choose a Mid-Week Bible study group or location type.');
  }

  if (!Number.isSafeInteger(input.headcount) || input.headcount < 0 || input.headcount > 100_000) {
    throw new Error('Enter a valid attendance count between 0 and 100,000.');
  }

  if (input.headcount === 0 && input.attendeeIds.length === 0) {
    throw new Error('Enter an attendance count greater than 0.');
  }

  const entry: V2AttendanceEntry = {
    attendeeIds: [...new Set(input.attendeeIds)],
    date: input.date,
    facilitator: input.kind === 'word-digest' ? facilitator : '',
    headcount: input.headcount,
    id: crypto.randomUUID(),
    kind: input.kind,
    midweekChannel: input.kind === 'midweek-bible-study' ? input.midweekChannel : null,
    note,
    serviceDay: input.serviceDay,
    serviceName,
    venue,
    wordDigestClass: input.kind === 'word-digest' ? input.wordDigestClass : null
  };

  v2AttendanceEntries.update((current) => [entry, ...current]);

  return entry;
}

export function filterV2Attendance(
  entries: V2AttendanceEntry[],
  filters: {
    anchor: string;
    kind: 'all' | V2AttendanceKind;
    period: CalendarPeriod;
    query: string;
    serviceDay: 'all' | V2ServiceDay;
  }
): V2AttendanceEntry[] {
  const range = calendarBounds(filters.period, filters.anchor);
  const needle = filters.query.trim().toLocaleLowerCase();

  return entries
    .filter((entry) => {
      if (entry.date < range.start || entry.date > range.end) return false;
      if (filters.serviceDay !== 'all' && entry.serviceDay !== filters.serviceDay) return false;
      if (filters.kind !== 'all' && entry.kind !== filters.kind) return false;

      if (!needle) return true;

      const haystack = [
        entry.serviceName,
        entry.venue,
        entry.facilitator,
        v2ServiceDayLabel(entry.serviceDay),
        v2AttendanceKindLabel(entry.kind),
        wordDigestClassLabel(entry.wordDigestClass),
        midweekChannelLabel(entry.midweekChannel),
        entry.note
      ]
        .join(' ')
        .toLocaleLowerCase();

      return haystack.includes(needle);
    })
    .sort(
      (left, right) =>
        right.date.localeCompare(left.date) || left.serviceName.localeCompare(right.serviceName)
    );
}

export function summarizeV2Attendance(entries: V2AttendanceEntry[]) {
  let sundayServicesTotal = 0;
  let wordDigestTotal = 0;
  let midweekTotal = 0;
  let fridayTotal = 0;

  const wordDigestByClass: Record<WordDigestClass, number> = {
    'first-timers': 0,
    experience: 0,
    assimilation: 0,
    assurance: 0,
    doctrine: 0,
    growth: 0
  };

  const midweekByChannel: Record<MidweekChannel, number> = {
    'in-person-english': 0,
    'in-person-akan': 0,
    gadels: 0,
    online: 0,
    'home-location': 0
  };

  for (const entry of entries) {
    const count = effectiveAttendanceCount(entry);

    if (entry.kind === 'word-digest') {
      wordDigestTotal += count;
      if (entry.wordDigestClass) {
        wordDigestByClass[entry.wordDigestClass] += count;
      }
    } else if (entry.serviceDay === 'sunday') {
      sundayServicesTotal += count;
    } else if (entry.serviceDay === 'mid-week') {
      midweekTotal += count;
      if (entry.midweekChannel) {
        midweekByChannel[entry.midweekChannel] += count;
      }
    } else if (entry.serviceDay === 'friday') {
      fridayTotal += count;
    }
  }

  return {
    fridayTotal,
    midweekByChannel,
    midweekTotal,
    sundayServicesTotal,
    wordDigestByClass,
    wordDigestTotal
  };
}
