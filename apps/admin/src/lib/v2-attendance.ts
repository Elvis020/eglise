import { writable } from 'svelte/store';
import { calendarBounds, todayIso, validDate, type CalendarPeriod } from '$lib/calendar-period';

export type V2ServiceDay = 'sunday' | 'mid-week' | 'friday';
export type V2AttendanceGroup = 'adults' | 'gadel';
export type WordDigestClass =
  'first-timers' | 'experience' | 'assimilation' | 'assurance' | 'doctrine' | 'growth';

export type WordDigestSession = {
  attendeeIds: string[];
  facilitator: string;
  headcount: number;
  wordDigestClass: WordDigestClass;
};

export type V2AttendanceEntry = {
  attendeeIds: string[];
  date: string;
  group: V2AttendanceGroup;
  headcount: number;
  id: string;
  location: string;
  note: string;
  serviceDay: V2ServiceDay;
  serviceName: string;
  wordDigestSessions: WordDigestSession[];
};

export type NewV2AttendanceInput = Omit<V2AttendanceEntry, 'id'>;

export const v2ServiceDays: { label: string; value: V2ServiceDay }[] = [
  { label: 'Sunday service', value: 'sunday' },
  { label: 'Mid-Week service', value: 'mid-week' },
  { label: 'Friday service', value: 'friday' }
];

export const v2AttendanceGroups: { label: string; value: V2AttendanceGroup }[] = [
  { label: 'Adults', value: 'adults' },
  { label: 'Gadel', value: 'gadel' }
];

export const wordDigestClasses: { label: string; value: WordDigestClass }[] = [
  { label: 'First Timers', value: 'first-timers' },
  { label: 'Experience', value: 'experience' },
  { label: 'Assimilation', value: 'assimilation' },
  { label: 'Assurance', value: 'assurance' },
  { label: 'Doctrine', value: 'doctrine' },
  { label: 'Growth', value: 'growth' }
];

export const defaultV2AttendanceLocations: string[] = [
  'Main Auditorium',
  'Akan Hall',
  'Gadel Hall',
  'East Legon Branch',
  'Online'
];

export const v2AttendanceLocations = writable<string[]>([...defaultV2AttendanceLocations]);

export const suggestedAttendanceNames: Record<V2ServiceDay, string[]> = {
  sunday: ['First service English', 'First service Akan', 'Second service'],
  'mid-week': ['Wednesday Bible Study'],
  friday: ['Friday Prayer Service']
};

export function v2ServiceDayLabel(day: V2ServiceDay): string {
  return v2ServiceDays.find((item) => item.value === day)?.label ?? 'Sunday service';
}

export function v2AttendanceGroupLabel(group: V2AttendanceGroup): string {
  return v2AttendanceGroups.find((item) => item.value === group)?.label ?? 'Adults';
}

export function wordDigestClassLabel(value: WordDigestClass | null): string {
  if (!value) return '';

  return wordDigestClasses.find((item) => item.value === value)?.label ?? '';
}

export function effectiveAttendanceCount(
  entry: Pick<V2AttendanceEntry, 'attendeeIds' | 'headcount'>
): number {
  return Math.max(entry.headcount, entry.attendeeIds.length);
}

export function wordDigestSessionCount(
  session: Pick<WordDigestSession, 'attendeeIds' | 'headcount'>
): number {
  return Math.max(session.headcount, session.attendeeIds.length);
}

export function entryWordDigestCount(entry: Pick<V2AttendanceEntry, 'wordDigestSessions'>): number {
  return entry.wordDigestSessions.reduce(
    (sum, session) => sum + wordDigestSessionCount(session),
    0
  );
}

export function addV2AttendanceLocation(name: string): string {
  const normalized = name.trim().replace(/\s+/g, ' ');

  if (!normalized || normalized.length > 80) {
    throw new Error('Enter a location name between 1 and 80 characters.');
  }

  let resolved = normalized;

  v2AttendanceLocations.update((current) => {
    const existing = current.find(
      (item) => item.toLocaleLowerCase() === normalized.toLocaleLowerCase()
    );

    if (existing) {
      resolved = existing;

      return current;
    }

    return [...current, normalized];
  });

  return resolved;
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
      serviceName: 'First service English',
      location: 'Main Auditorium',
      group: 'adults',
      headcount: 215,
      attendeeIds: ['person-1', 'person-2', 'person-4'],
      note: 'Morning English service.',
      wordDigestSessions: [
        {
          wordDigestClass: 'first-timers',
          facilitator: 'Ama',
          headcount: 23,
          attendeeIds: ['person-6']
        },
        {
          wordDigestClass: 'experience',
          facilitator: 'Joe',
          headcount: 39,
          attendeeIds: ['person-3', 'person-5']
        },
        {
          wordDigestClass: 'assimilation',
          facilitator: 'Harry',
          headcount: 45,
          attendeeIds: ['person-7']
        }
      ]
    },
    {
      id: 'v2-att-2',
      date: sunday,
      serviceDay: 'sunday',
      serviceName: 'First service English',
      location: 'Gadel Hall',
      group: 'gadel',
      headcount: 48,
      attendeeIds: ['person-8'],
      note: 'Children and teens Sunday service.',
      wordDigestSessions: []
    },
    {
      id: 'v2-att-3',
      date: sunday,
      serviceDay: 'sunday',
      serviceName: 'First service Akan',
      location: 'Akan Hall',
      group: 'adults',
      headcount: 148,
      attendeeIds: ['person-9', 'person-10'],
      note: 'Morning Akan service.',
      wordDigestSessions: [
        {
          wordDigestClass: 'assurance',
          facilitator: 'Esi Mensah',
          headcount: 17,
          attendeeIds: ['person-11']
        },
        {
          wordDigestClass: 'doctrine',
          facilitator: 'Kwame Boateng',
          headcount: 25,
          attendeeIds: ['person-12']
        },
        {
          wordDigestClass: 'growth',
          facilitator: 'Abena Osei',
          headcount: 28,
          attendeeIds: ['person-13']
        }
      ]
    },
    {
      id: 'v2-att-4',
      date: sunday,
      serviceDay: 'sunday',
      serviceName: 'Second service',
      location: 'Main Auditorium',
      group: 'adults',
      headcount: 184,
      attendeeIds: ['person-14'],
      note: 'Late morning service.',
      wordDigestSessions: []
    },
    {
      id: 'v2-att-5',
      date: wednesday,
      serviceDay: 'mid-week',
      serviceName: 'Wednesday Bible Study',
      location: 'Main Auditorium',
      group: 'adults',
      headcount: 110,
      attendeeIds: ['person-1', 'person-3'],
      note: 'Combined English and Akan auditorium study.',
      wordDigestSessions: []
    },
    {
      id: 'v2-att-6',
      date: wednesday,
      serviceDay: 'mid-week',
      serviceName: 'Wednesday Bible Study',
      location: 'Gadel Hall',
      group: 'gadel',
      headcount: 24,
      attendeeIds: ['person-8'],
      note: 'Mid-Week Gadel class.',
      wordDigestSessions: []
    },
    {
      id: 'v2-att-7',
      date: friday,
      serviceDay: 'friday',
      serviceName: 'Friday Prayer Service',
      location: 'Main Auditorium',
      group: 'adults',
      headcount: 96,
      attendeeIds: ['person-2', 'person-4'],
      note: 'Evening prayer gathering.',
      wordDigestSessions: []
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
  const sunday = clampDateToCurrentMonth(mostRecentWeekday(0, today), today);
  const wednesday = clampDateToCurrentMonth(mostRecentWeekday(3, today), today);
  const friday = clampDateToCurrentMonth(mostRecentWeekday(5, today), today);
  const prevMonthSunday = monthDayIso(today, -1, 22);
  const prevMonthWednesday = monthDayIso(today, -1, 18);
  const prevMonthFriday = monthDayIso(today, -1, 20);

  return [
    ...createSampleV2Attendance(today).map((entry, index) => ({
      ...entry,
      id: `v2-curr-${index + 1}`,
      date:
        entry.serviceDay === 'sunday'
          ? sunday
          : entry.serviceDay === 'mid-week'
            ? wednesday
            : friday
    })),
    {
      id: 'v2-prev-1',
      date: prevMonthSunday,
      serviceDay: 'sunday',
      serviceName: 'First service English',
      location: 'Main Auditorium',
      group: 'adults',
      headcount: 204,
      attendeeIds: ['person-1', 'person-2'],
      note: 'Previous month Sunday service.',
      wordDigestSessions: [
        {
          wordDigestClass: 'first-timers',
          facilitator: 'Ama',
          headcount: 19,
          attendeeIds: []
        },
        {
          wordDigestClass: 'experience',
          facilitator: 'Joe',
          headcount: 34,
          attendeeIds: []
        }
      ]
    },
    {
      id: 'v2-prev-2',
      date: prevMonthWednesday,
      serviceDay: 'mid-week',
      serviceName: 'Wednesday Bible Study',
      location: 'East Legon Branch',
      group: 'adults',
      headcount: 64,
      attendeeIds: ['person-4'],
      note: 'Branch Bible study.',
      wordDigestSessions: []
    },
    {
      id: 'v2-prev-3',
      date: prevMonthFriday,
      serviceDay: 'friday',
      serviceName: 'Friday Prayer Service',
      location: 'Main Auditorium',
      group: 'adults',
      headcount: 88,
      attendeeIds: [],
      note: 'Previous month prayer gathering.',
      wordDigestSessions: []
    }
  ];
}

export function ensureCurrentV2Attendance(today = todayIso()): void {
  const bounds = calendarBounds('month', today);

  v2AttendanceEntries.update((entries) => {
    const hasCurrentMonth = entries.some(
      (entry) => entry.date >= bounds.start && entry.date <= bounds.end
    );

    if (hasCurrentMonth) return entries;

    const onlySamples = entries.every((entry) => entry.id.startsWith('v2-att-'));

    return onlySamples
      ? createCurrentV2Attendance(today)
      : [...createCurrentV2Attendance(today), ...entries];
  });
}

export function addV2AttendanceEntry(
  input: NewV2AttendanceInput,
  today = todayIso()
): V2AttendanceEntry {
  const serviceName = input.serviceName.trim().replace(/\s+/g, ' ');
  const location = addV2AttendanceLocation(input.location);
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

  if (!Number.isSafeInteger(input.headcount) || input.headcount < 0 || input.headcount > 100_000) {
    throw new Error('Enter a valid attendance count between 0 and 100,000.');
  }

  const attendeeIds = [...new Set(input.attendeeIds)];

  if (input.headcount === 0 && attendeeIds.length === 0) {
    throw new Error('Enter an attendance count greater than 0 or select attendees.');
  }

  const wordDigestSessions: WordDigestSession[] = [];

  for (const session of input.wordDigestSessions) {
    const facilitator = session.facilitator.trim().replace(/\s+/g, ' ');
    const sessionAttendees = [...new Set(session.attendeeIds)];

    if (
      !Number.isSafeInteger(session.headcount) ||
      session.headcount < 0 ||
      session.headcount > 100_000
    ) {
      throw new Error(`Enter a valid count for ${wordDigestClassLabel(session.wordDigestClass)}.`);
    }

    const effectiveCount = Math.max(session.headcount, sessionAttendees.length);

    if (effectiveCount === 0 && !facilitator) continue;

    if (!facilitator) {
      throw new Error(
        `Enter the facilitator name for ${wordDigestClassLabel(session.wordDigestClass)}.`
      );
    }

    wordDigestSessions.push({
      attendeeIds: sessionAttendees,
      facilitator,
      headcount: effectiveCount,
      wordDigestClass: session.wordDigestClass
    });
  }

  const entry: V2AttendanceEntry = {
    attendeeIds,
    date: input.date,
    group: input.group,
    headcount: Math.max(input.headcount, attendeeIds.length),
    id: crypto.randomUUID(),
    location,
    note,
    serviceDay: input.serviceDay,
    serviceName,
    wordDigestSessions
  };

  v2AttendanceEntries.update((current) => [entry, ...current]);

  return entry;
}

export function filterV2Attendance(
  entries: V2AttendanceEntry[],
  filters: {
    anchor: string;
    group: 'all' | V2AttendanceGroup;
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
      if (filters.group !== 'all' && entry.group !== filters.group) return false;

      if (!needle) return true;

      const digestHaystack = entry.wordDigestSessions
        .map((session) => `${wordDigestClassLabel(session.wordDigestClass)} ${session.facilitator}`)
        .join(' ');

      const haystack = [
        entry.serviceName,
        entry.location,
        v2AttendanceGroupLabel(entry.group),
        v2ServiceDayLabel(entry.serviceDay),
        digestHaystack,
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

  const groupTotals: Record<V2AttendanceGroup, number> = {
    adults: 0,
    gadel: 0
  };

  for (const entry of entries) {
    const count = effectiveAttendanceCount(entry);

    groupTotals[entry.group] += count;

    if (entry.serviceDay === 'sunday') sundayServicesTotal += count;
    else if (entry.serviceDay === 'mid-week') midweekTotal += count;
    else if (entry.serviceDay === 'friday') fridayTotal += count;

    for (const session of entry.wordDigestSessions) {
      const sessionCount = wordDigestSessionCount(session);

      wordDigestTotal += sessionCount;
      wordDigestByClass[session.wordDigestClass] += sessionCount;
    }
  }

  return {
    fridayTotal,
    groupTotals,
    midweekTotal,
    sundayServicesTotal,
    wordDigestByClass,
    wordDigestTotal
  };
}
