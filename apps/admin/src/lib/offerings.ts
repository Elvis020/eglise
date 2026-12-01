import { writable } from 'svelte/store';
import { calendarBounds, todayIso, validDate, type CalendarPeriod } from '$lib/calendar-period';
import { money } from '$lib/welfare';

export type OfferingServiceDay = 'sunday' | 'mid-week' | 'friday';
export type OfferingCategory = 'service-offering' | 'welfare-offering' | 'project-offering';

export type OfferingRecord = {
  amount: number;
  category: OfferingCategory;
  date: string;
  id: string;
  note: string;
  serviceDay: OfferingServiceDay;
  serviceName: string;
};

export type NewOfferingInput = Omit<OfferingRecord, 'id'>;

export const offeringServiceDays: { label: string; value: OfferingServiceDay }[] = [
  { label: 'Sunday service', value: 'sunday' },
  { label: 'Mid-Week service', value: 'mid-week' },
  { label: 'Friday service', value: 'friday' }
];

export const offeringCategories: { label: string; value: OfferingCategory }[] = [
  { label: 'Regular offering', value: 'service-offering' },
  { label: 'Welfare offering', value: 'welfare-offering' },
  { label: 'Project offering', value: 'project-offering' }
];

export const suggestedServiceNames: Record<OfferingServiceDay, string[]> = {
  sunday: ['First service English', 'First service Akan', 'Second service'],
  'mid-week': ['Wednesday Bible Study'],
  friday: ['Friday Prayer Service']
};

export function serviceDayLabel(day: OfferingServiceDay): string {
  return offeringServiceDays.find((item) => item.value === day)?.label ?? 'Sunday service';
}

export function offeringCategoryLabel(category: OfferingCategory): string {
  return offeringCategories.find((item) => item.value === category)?.label ?? 'Regular offering';
}

function mostRecentWeekday(targetWeekday: number, today = todayIso()): string {
  const date = new Date(`${today}T12:00:00Z`);
  const diff = (date.getUTCDay() - targetWeekday + 7) % 7;

  date.setUTCDate(date.getUTCDate() - diff);

  return date.toISOString().slice(0, 10);
}

export function createSampleOfferings(today = todayIso()): OfferingRecord[] {
  const recentSunday = mostRecentWeekday(0, today);
  const recentWednesday = mostRecentWeekday(3, today);
  const recentFriday = mostRecentWeekday(5, today);

  return [
    {
      id: 'sample-offering-1',
      date: recentSunday,
      serviceDay: 'sunday',
      serviceName: 'First service English',
      category: 'service-offering',
      amount: 485000,
      note: 'Main auditorium morning collection.'
    },
    {
      id: 'sample-offering-2',
      date: recentSunday,
      serviceDay: 'sunday',
      serviceName: 'First service English',
      category: 'welfare-offering',
      amount: 142000,
      note: 'Monthly welfare support collection.'
    },
    {
      id: 'sample-offering-3',
      date: recentSunday,
      serviceDay: 'sunday',
      serviceName: 'First service Akan',
      category: 'service-offering',
      amount: 312500,
      note: 'Akan hall first service.'
    },
    {
      id: 'sample-offering-4',
      date: recentSunday,
      serviceDay: 'sunday',
      serviceName: 'Second service',
      category: 'project-offering',
      amount: 265000,
      note: 'Building project contribution.'
    },
    {
      id: 'sample-offering-5',
      date: recentWednesday,
      serviceDay: 'mid-week',
      serviceName: 'Wednesday Bible Study',
      category: 'service-offering',
      amount: 94000,
      note: 'Mid-week evening service.'
    },
    {
      id: 'sample-offering-6',
      date: recentFriday,
      serviceDay: 'friday',
      serviceName: 'Friday Prayer Service',
      category: 'service-offering',
      amount: 118500,
      note: 'Friday evening prayer offering.'
    }
  ];
}

export const offeringRecords = writable<OfferingRecord[]>(createSampleOfferings());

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

export function createV2SampleOfferings(today = todayIso()): OfferingRecord[] {
  const recentSunday = clampDateToCurrentMonth(mostRecentWeekday(0, today), today);
  const recentWednesday = clampDateToCurrentMonth(mostRecentWeekday(3, today), today);
  const recentFriday = clampDateToCurrentMonth(mostRecentWeekday(5, today), today);
  const prevMonthLateSunday = monthDayIso(today, -1, 29);
  const prevMonthMidWednesday = monthDayIso(today, -1, 25);
  const prevMonthMidFriday = monthDayIso(today, -1, 20);
  const prevMonthEarlySunday = monthDayIso(today, -1, 15);
  const prevMonthFirstSunday = monthDayIso(today, -1, 8);
  const twoMonthsAgoSunday = monthDayIso(today, -2, 25);
  const twoMonthsAgoWednesday = monthDayIso(today, -2, 21);
  const twoMonthsAgoFriday = monthDayIso(today, -2, 16);

  return [
    {
      id: 'v2-sample-offering-1',
      date: recentSunday,
      serviceDay: 'sunday',
      serviceName: 'First service English',
      category: 'service-offering',
      amount: 485000,
      note: 'Main auditorium morning collection.'
    },
    {
      id: 'v2-sample-offering-2',
      date: recentSunday,
      serviceDay: 'sunday',
      serviceName: 'First service English',
      category: 'welfare-offering',
      amount: 142000,
      note: 'Monthly welfare support collection.'
    },
    {
      id: 'v2-sample-offering-2b',
      date: recentSunday,
      serviceDay: 'sunday',
      serviceName: 'First service English',
      category: 'project-offering',
      amount: 195000,
      note: 'First service English building project collection.'
    },
    {
      id: 'v2-sample-offering-3',
      date: recentSunday,
      serviceDay: 'sunday',
      serviceName: 'First service Akan',
      category: 'service-offering',
      amount: 312500,
      note: 'Akan hall first service.'
    },
    {
      id: 'v2-sample-offering-3b',
      date: recentSunday,
      serviceDay: 'sunday',
      serviceName: 'First service Akan',
      category: 'welfare-offering',
      amount: 86000,
      note: 'Akan hall welfare collection.'
    },
    {
      id: 'v2-sample-offering-3c',
      date: recentSunday,
      serviceDay: 'sunday',
      serviceName: 'First service Akan',
      category: 'project-offering',
      amount: 115000,
      note: 'Akan hall project collection.'
    },
    {
      id: 'v2-sample-offering-4',
      date: recentSunday,
      serviceDay: 'sunday',
      serviceName: 'Second service',
      category: 'service-offering',
      amount: 248000,
      note: 'Second service regular collection.'
    },
    {
      id: 'v2-sample-offering-4b',
      date: recentSunday,
      serviceDay: 'sunday',
      serviceName: 'Second service',
      category: 'welfare-offering',
      amount: 74000,
      note: 'Second service welfare support.'
    },
    {
      id: 'v2-sample-offering-5',
      date: recentSunday,
      serviceDay: 'sunday',
      serviceName: 'Second service',
      category: 'project-offering',
      amount: 265000,
      note: 'Building project contribution.'
    },
    {
      id: 'v2-sample-offering-6',
      date: recentWednesday,
      serviceDay: 'mid-week',
      serviceName: 'Wednesday Bible Study',
      category: 'service-offering',
      amount: 94000,
      note: 'Mid-week evening service.'
    },
    {
      id: 'v2-sample-offering-6b',
      date: recentWednesday,
      serviceDay: 'mid-week',
      serviceName: 'Wednesday Bible Study',
      category: 'welfare-offering',
      amount: 36500,
      note: 'Mid-week welfare support.'
    },
    {
      id: 'v2-sample-offering-6c',
      date: recentWednesday,
      serviceDay: 'mid-week',
      serviceName: 'Wednesday Bible Study',
      category: 'project-offering',
      amount: 52000,
      note: 'Mid-week project contribution.'
    },
    {
      id: 'v2-sample-offering-7',
      date: recentFriday,
      serviceDay: 'friday',
      serviceName: 'Friday Prayer Service',
      category: 'service-offering',
      amount: 118500,
      note: 'Friday evening prayer offering.'
    },
    {
      id: 'v2-sample-offering-8',
      date: recentFriday,
      serviceDay: 'friday',
      serviceName: 'Friday Prayer Service',
      category: 'welfare-offering',
      amount: 48000,
      note: 'Friday benevolence support.'
    },
    {
      id: 'v2-sample-offering-8b',
      date: recentFriday,
      serviceDay: 'friday',
      serviceName: 'Friday Prayer Service',
      category: 'project-offering',
      amount: 64000,
      note: 'Friday prayer service project collection.'
    },
    {
      id: 'v2-sample-offering-9',
      date: prevMonthLateSunday,
      serviceDay: 'sunday',
      serviceName: 'First service English',
      category: 'service-offering',
      amount: 462000,
      note: 'Main auditorium morning collection.'
    },
    {
      id: 'v2-sample-offering-10',
      date: prevMonthLateSunday,
      serviceDay: 'sunday',
      serviceName: 'First service Akan',
      category: 'service-offering',
      amount: 298000,
      note: 'Akan hall first service.'
    },
    {
      id: 'v2-sample-offering-11',
      date: prevMonthMidWednesday,
      serviceDay: 'mid-week',
      serviceName: 'Wednesday Bible Study',
      category: 'service-offering',
      amount: 88500,
      note: 'Mid-week teaching service.'
    },
    {
      id: 'v2-sample-offering-12',
      date: prevMonthMidFriday,
      serviceDay: 'friday',
      serviceName: 'Friday Prayer Service',
      category: 'welfare-offering',
      amount: 112000,
      note: 'Monthly welfare support drive.'
    },
    {
      id: 'v2-sample-offering-13',
      date: prevMonthEarlySunday,
      serviceDay: 'sunday',
      serviceName: 'Second service',
      category: 'project-offering',
      amount: 340000,
      note: 'Sanctuary sound upgrade.'
    },
    {
      id: 'v2-sample-offering-14',
      date: prevMonthFirstSunday,
      serviceDay: 'sunday',
      serviceName: 'First service English',
      category: 'service-offering',
      amount: 439000,
      note: 'First Sunday thanksgiving service.'
    },
    {
      id: 'v2-sample-offering-15',
      date: twoMonthsAgoSunday,
      serviceDay: 'sunday',
      serviceName: 'First service English',
      category: 'service-offering',
      amount: 451000,
      note: 'Main auditorium morning collection.'
    },
    {
      id: 'v2-sample-offering-16',
      date: twoMonthsAgoSunday,
      serviceDay: 'sunday',
      serviceName: 'Second service',
      category: 'project-offering',
      amount: 215000,
      note: 'Building project contribution.'
    },
    {
      id: 'v2-sample-offering-17',
      date: twoMonthsAgoWednesday,
      serviceDay: 'mid-week',
      serviceName: 'Wednesday Bible Study',
      category: 'service-offering',
      amount: 84000,
      note: 'Mid-week evening service.'
    },
    {
      id: 'v2-sample-offering-18',
      date: twoMonthsAgoFriday,
      serviceDay: 'friday',
      serviceName: 'Friday Prayer Service',
      category: 'welfare-offering',
      amount: 96000,
      note: 'Friday benevolence support.'
    }
  ];
}

export function ensureV2SampleOfferings(today = todayIso()): void {
  const bounds = calendarBounds('month', today);

  offeringRecords.update((records) => {
    const hasCurrentMonthSample = records.some(
      (record) => record.date >= bounds.start && record.date <= bounds.end
    );

    if (hasCurrentMonthSample) return records;

    const onlyDefaultSamples = records.every((record) => record.id.startsWith('sample-offering-'));

    return onlyDefaultSamples
      ? createV2SampleOfferings(today)
      : [...createV2SampleOfferings(today), ...records];
  });
}

function validateOfferingInput(input: NewOfferingInput, today: string): NewOfferingInput {
  const serviceName = input.serviceName.trim().replace(/\s+/g, ' ');
  const note = input.note.trim();

  if (!validDate(input.date)) {
    throw new Error('Enter a valid service date.');
  }

  if (input.date > today) {
    throw new Error('A recorded offering cannot have a future date.');
  }

  if (!serviceName || serviceName.length > 80) {
    throw new Error('Enter a service name between 1 and 80 characters.');
  }

  if (!Number.isSafeInteger(input.amount) || input.amount <= 0 || input.amount > 100_000_000_000) {
    throw new Error(
      'Enter a positive amount of up to GHS 1,000,000,000 with at most two decimal places.'
    );
  }

  return {
    amount: input.amount,
    category: input.category,
    date: input.date,
    note,
    serviceDay: input.serviceDay,
    serviceName
  };
}

export function addOfferingRecord(input: NewOfferingInput, today = todayIso()): OfferingRecord {
  const validated = validateOfferingInput(input, today);
  const record: OfferingRecord = {
    ...validated,
    id: crypto.randomUUID()
  };

  offeringRecords.update((current) => [record, ...current]);

  return record;
}

export function updateOfferingRecord(
  id: string,
  input: NewOfferingInput,
  today = todayIso()
): OfferingRecord {
  const validated = validateOfferingInput(input, today);
  let updated: OfferingRecord | undefined;

  offeringRecords.update((current) =>
    current.map((record) => {
      if (record.id !== id) return record;
      updated = { ...validated, id };

      return updated;
    })
  );

  if (!updated) {
    throw new Error('Offering record not found.');
  }

  return updated;
}

export function filterOfferings(
  records: OfferingRecord[],
  filters: {
    anchor: string;
    category: 'all' | OfferingCategory;
    period: CalendarPeriod;
    query: string;
    serviceDay: 'all' | OfferingServiceDay;
  }
): OfferingRecord[] {
  const range = calendarBounds(filters.period, filters.anchor);
  const needle = filters.query.trim().toLocaleLowerCase();

  return records
    .filter((record) => {
      if (record.date < range.start || record.date > range.end) return false;
      if (filters.serviceDay !== 'all' && record.serviceDay !== filters.serviceDay) return false;
      if (filters.category !== 'all' && record.category !== filters.category) return false;

      if (!needle) return true;

      const haystack =
        `${record.serviceName} ${serviceDayLabel(record.serviceDay)} ${offeringCategoryLabel(record.category)} ${record.note}`.toLocaleLowerCase();

      return haystack.includes(needle);
    })
    .sort(
      (left, right) =>
        right.date.localeCompare(left.date) || left.serviceName.localeCompare(right.serviceName)
    );
}

export type ServiceOfferingSummary = {
  project: number;
  regular: number;
  serviceDay: OfferingServiceDay;
  serviceName: string;
  total: number;
  welfare: number;
};

export function summarizeOfferings(records: OfferingRecord[]) {
  const byCategory: Record<OfferingCategory, number> = {
    'service-offering': 0,
    'welfare-offering': 0,
    'project-offering': 0
  };
  const serviceMap = new Map<string, ServiceOfferingSummary>();
  let total = 0;

  for (const record of records) {
    total += record.amount;
    byCategory[record.category] += record.amount;

    const key = `${record.serviceDay}:${record.serviceName.toLocaleLowerCase()}`;
    const existing = serviceMap.get(key) ?? {
      project: 0,
      regular: 0,
      serviceDay: record.serviceDay,
      serviceName: record.serviceName,
      total: 0,
      welfare: 0
    };

    existing.total += record.amount;
    if (record.category === 'service-offering') existing.regular += record.amount;
    if (record.category === 'welfare-offering') existing.welfare += record.amount;
    if (record.category === 'project-offering') existing.project += record.amount;

    serviceMap.set(key, existing);
  }

  return {
    byCategory,
    byService: [...serviceMap.values()].sort((left, right) => right.total - left.total),
    total
  };
}

export { money };
