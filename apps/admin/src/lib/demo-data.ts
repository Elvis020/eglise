import type { AttendanceEvent } from './attendance';
import { todayIso } from './calendar-period';
import { initialPeople, type Person, type PersonKind } from './domain';
import type { WelfareRecord } from './welfare';

// Shared directory identities keep reports, attendance and welfare connected.
const personIds = initialPeople.map((person) => person.id);

export const LARGE_DEMO_PERSON_COUNT = 5_000;
export const LARGE_DEMO_ATTENDANCE_EVENT_COUNT = 260;
export const LARGE_DEMO_WELFARE_RECORD_COUNT = 2_000;
export const HOSTED_DEMO_PERSON_PREFIX = 'hosted-demo-person-20261128-';

const largeDemoNames = [
  'Abena',
  'Adwoa',
  'Akosua',
  'Ama',
  'Comfort',
  'Esi',
  'Efua',
  'Gladys',
  'Kofi',
  'Kojo',
  'Kwame',
  'Michael',
  'Nana',
  'Yaw'
];
const largeDemoSurnames = [
  'Addai',
  'Adu',
  'Ansah',
  'Appiah',
  'Asante',
  'Boateng',
  'Danquah',
  'Mensah',
  'Nyarko',
  'Osei',
  'Owusu',
  'Sarpong',
  'Tetteh',
  'Yeboah'
];
const largeDemoNeighbourhoods = [
  'Adabraka',
  'Adenta',
  'Achimota',
  'Dansoman',
  'East Legon',
  'Kaneshie',
  'Labone',
  'Madina',
  'Nungua',
  'Osu',
  'Teshie',
  'Tema Community 12'
];

function clonePerson(person: Person): Person {
  return {
    ...person,
    journey: person.journey.map((entry) => ({ ...entry })),
    membership: {
      ...person.membership,
      history: person.membership.history.map((entry) => ({ ...entry }))
    },
    recordHistory: person.recordHistory.map((entry) => ({ ...entry }))
  };
}

/** Builds an intentionally fictional, deterministic directory for local demos. */
export function createLargeDemoPeople(anchor = todayIso()): Person[] {
  const people = initialPeople.map(clonePerson);

  for (let index = people.length; index < LARGE_DEMO_PERSON_COUNT; index += 1) {
    const number = index + 1;
    const kind: PersonKind =
      index % 17 === 0 ? 'first-timer' : index % 7 === 0 ? 'visitor' : 'person';
    const recognised = kind === 'person' && index % 3 !== 0;
    const recordedOn = offsetDate(anchor, -(30 + (index % 900)));
    const name = `${largeDemoNames[index % largeDemoNames.length]} ${largeDemoSurnames[(index * 5) % largeDemoSurnames.length]} Demo ${String(number).padStart(4, '0')}`;

    people.push({
      id: `demo-person-${String(number).padStart(4, '0')}`,
      name,
      kind,
      phone: `+1202555${String(100 + (index % 100)).padStart(4, '0')}`,
      neighbourhood: largeDemoNeighbourhoods[index % largeDemoNeighbourhoods.length],
      journey: [{ stage: kind, recordedOn, note: 'Synthetic local demo record.' }],
      membership: {
        recognised,
        assimilationCompletedOn: recognised ? recordedOn : '',
        evidence: recognised ? 'Synthetic recognition register.' : '',
        recognisedOn: recognised ? recordedOn : '',
        correctionNote: '',
        history: recognised
          ? [{ action: 'recognised', recordedOn, note: 'Synthetic recognition register.' }]
          : []
      },
      recordState: 'active',
      recordHistory: [{ action: 'created', recordedOn, note: 'Synthetic local demo record.' }]
    });
  }

  return people;
}

function offsetDate(anchor: string, days: number): string {
  const date = new Date(`${anchor}T12:00:00Z`);

  date.setUTCDate(date.getUTCDate() + days);

  return date.toISOString().slice(0, 10);
}

function monthStart(anchor: string, offset: number): string {
  const date = new Date(`${anchor}T12:00:00Z`);

  date.setUTCDate(1);
  date.setUTCMonth(date.getUTCMonth() + offset);

  return date.toISOString().slice(0, 10);
}

export function createDemoAttendanceEvents(anchor = todayIso()): AttendanceEvent[] {
  const offsets = [0, 1, 3, 7, 10, 14, 17, 21, 24, 28, 35, 42, 49, 60, 75, 90, 120, 180, 370, 400];

  return offsets.map((days, index) => {
    const date = offsetDate(anchor, -days);
    const weekday = new Date(`${date}T12:00:00Z`).getUTCDay();
    const isSunday = weekday === 0;
    const typeId = isSunday ? 'sunday-service' : index % 3 ? 'midweek-service' : 'special-event';
    const typeLabel = isSunday ? 'Sunday service' : index % 3 ? 'Midweek service' : 'Special event';
    const label = isSunday
      ? 'Sunday worship'
      : index % 3
        ? 'Prayer and fellowship'
        : 'Community gathering';
    const attendeeIds = personIds.filter((_, personIndex) => (personIndex + index) % 4 !== 0);
    const status = index === 0 ? 'open' : 'complete';
    const recordedAt = `${date}T12:00:00.000Z`;

    return {
      id: `demo-attendance-${index + 1}`,
      typeId,
      typeLabel,
      label: `${label} · demo ${index + 1}`,
      date,
      startsAt: isSunday ? '09:00' : '18:00',
      leader: 'Demo service team',
      status,
      attendeeIds,
      manualHeadcount: index % 3 === 0 ? attendeeIds.length + 8 : null,
      history: [
        {
          action: 'Created',
          recordedAt,
          note: 'Synthetic demo event with linked directory attendees.'
        },
        ...(status === 'complete'
          ? [{ action: 'Event completed', recordedAt, note: 'Demo attendance entry completed.' }]
          : [])
      ],
      sampleSource: 'prototype' as const
    };
  });
}

export function createDemoWelfareRecords(anchor = todayIso()): WelfareRecord[] {
  const definitions = [
    {
      personId: 'akua-sarpong',
      title: 'Weekly household support',
      category: 'recurring-support',
      amount: 15000,
      recurrence: 'weekly'
    },
    {
      personId: 'nana-yeboah',
      title: 'Monthly education support',
      category: 'recurring-support',
      amount: 30000,
      recurrence: 'monthly'
    },
    {
      personId: 'comfort-adu',
      title: 'Monthly transport support',
      category: 'recurring-support',
      amount: 20000,
      recurrence: 'monthly'
    },
    {
      personId: 'efua-danquah',
      title: 'Emergency household assistance',
      category: 'emergency-assistance',
      amount: 45000,
      recurrence: null
    },
    {
      personId: 'kofi-appiah',
      title: 'Emergency transport assistance',
      category: 'emergency-assistance',
      amount: 12500,
      recurrence: null
    },
    {
      personId: 'esi-tetteh',
      title: 'Emergency accommodation assistance',
      category: 'emergency-assistance',
      amount: 60000,
      recurrence: null
    },
    {
      personId: 'kojo-boateng',
      title: 'Welfare fund contribution',
      category: 'contributions',
      amount: 10000,
      recurrence: null
    },
    {
      personId: 'adwoa-nyarko',
      title: 'Welfare fund contribution',
      category: 'contributions',
      amount: 25000,
      recurrence: null
    },
    {
      personId: 'kwame-osei',
      title: 'Community support contribution',
      category: 'contributions',
      amount: 7550,
      recurrence: null
    },
    {
      personId: 'elena-mensah',
      title: 'Education fund contribution',
      category: 'contributions',
      amount: 50000,
      recurrence: null
    },
    {
      personId: 'yaw-asante',
      title: 'Welfare fund contribution',
      category: 'contributions',
      amount: 15000,
      recurrence: null
    }
  ] satisfies (Pick<WelfareRecord, 'personId' | 'title' | 'category' | 'recurrence'> & {
    amount: number;
  })[];

  return definitions.map((definition, index) => {
    if (!personIds.includes(definition.personId)) {
      throw new Error(`Demo welfare references a missing directory person: ${definition.personId}`);
    }

    const { amount, ...details } = definition;
    const id = `demo-welfare-${index + 1}`;
    const dates = definition.recurrence
      ? [-2, -1, 0, 1, 2].map((offset) =>
          definition.recurrence === 'weekly'
            ? offsetDate(anchor, offset * 7)
            : monthStart(anchor, offset)
        )
      : [offsetDate(anchor, -(index - 3) * 3)];

    return {
      ...details,
      id,
      note: 'Synthetic demo record for exploring the connected welfare workflow.',
      startDate: dates[0],
      endDate: dates[dates.length - 1],
      payments: dates.map((dueDate, paymentIndex) => ({
        id: `${id}-${dueDate}`,
        dueDate,
        amount,
        paidOn: !definition.recurrence || paymentIndex === 0 ? dueDate : null
      })),
      sampleSource: 'prototype' as const
    };
  });
}

function largeDemoEventDate(anchor: string, index: number): string {
  // Keep current work useful while distributing the remaining history over four years.
  const recentOffsets = [0, 2, 5, 10, 16];

  return offsetDate(anchor, -(recentOffsets[index] ?? 22 + (index - recentOffsets.length) * 6));
}

export function createLargeDemoAttendanceEvents(
  people = createLargeDemoPeople(),
  anchor = todayIso()
): AttendanceEvent[] {
  const ids = people.map((person) => person.id);

  if (!ids.length) return [];

  return Array.from({ length: LARGE_DEMO_ATTENDANCE_EVENT_COUNT }, (_, index) => {
    const date = largeDemoEventDate(anchor, index);
    const isSunday = new Date(`${date}T12:00:00Z`).getUTCDay() === 0;
    const typeId = isSunday
      ? 'sunday-service'
      : index % 4 === 0
        ? 'special-event'
        : 'midweek-service';
    const typeLabel = isSunday
      ? 'Sunday service'
      : index % 4 === 0
        ? 'Special event'
        : 'Midweek service';
    const attendeeCount = Math.min(180 + (index % 180), ids.length);
    const attendeeIds = Array.from(
      { length: attendeeCount },
      (_, attendeeIndex) => ids[(index * 97 + attendeeIndex) % ids.length]
    );
    const status = index === 0 ? 'open' : 'complete';
    const recordedAt = `${date}T12:00:00.000Z`;

    return {
      id: `large-demo-attendance-${String(index + 1).padStart(3, '0')}`,
      typeId,
      typeLabel,
      label: `${isSunday ? 'Sunday worship' : index % 4 === 0 ? 'Community gathering' : 'Prayer and fellowship'} · local demo ${index + 1}`,
      date,
      startsAt: isSunday ? '09:00' : '18:00',
      leader: 'Local demo service team',
      status,
      attendeeIds,
      manualHeadcount: index % 3 === 0 ? attendeeCount + 8 : null,
      history: [
        {
          action: 'Created',
          recordedAt,
          note: 'Synthetic local demo event with linked attendees.'
        },
        ...(status === 'complete'
          ? [
              {
                action: 'Event completed',
                recordedAt,
                note: 'Synthetic attendance entry completed.'
              }
            ]
          : [])
      ],
      sampleSource: 'prototype' as const
    };
  });
}

export function createLargeDemoWelfareRecords(
  people = createLargeDemoPeople(),
  anchor = todayIso()
): WelfareRecord[] {
  if (!people.length) return [];

  return Array.from({ length: LARGE_DEMO_WELFARE_RECORD_COUNT }, (_, index) => {
    const category =
      index % 3 === 0
        ? 'recurring-support'
        : index % 3 === 1
          ? 'emergency-assistance'
          : 'contributions';
    const recurrence = category === 'recurring-support' ? (index % 2 ? 'weekly' : 'monthly') : null;
    const id = `large-demo-welfare-${String(index + 1).padStart(4, '0')}`;
    const amount = 5_000 + (index % 24) * 2_500;
    const dates =
      recurrence === 'weekly'
        ? [-14, -7, 0, 7, 14].map((days) => offsetDate(anchor, days))
        : recurrence === 'monthly'
          ? [-2, -1, 0, 1, 2].map((months) => monthStart(anchor, months))
          : [offsetDate(anchor, (index % 4) * 7 - 14)];

    return {
      id,
      category,
      personId: people[(index * 29) % people.length].id,
      title:
        category === 'recurring-support'
          ? `Household support ${String(index + 1).padStart(4, '0')}`
          : category === 'emergency-assistance'
            ? `Emergency assistance ${String(index + 1).padStart(4, '0')}`
            : `Welfare contribution ${String(index + 1).padStart(4, '0')}`,
      note: 'Synthetic local demo record. No real welfare activity is represented.',
      recurrence,
      startDate: dates[0],
      endDate: dates[dates.length - 1],
      payments: dates.map((dueDate, paymentIndex) => ({
        id: `${id}-${dueDate}`,
        dueDate,
        amount,
        paidOn:
          (paymentIndex === 0 || (!recurrence && index % 4 === 0)) && dueDate <= anchor
            ? dueDate
            : null
      })),
      sampleSource: 'prototype' as const
    };
  });
}

export function createLargeDemoData(anchor = todayIso()) {
  const people = createLargeDemoPeople(anchor);

  return {
    people,
    attendanceEvents: createLargeDemoAttendanceEvents(people, anchor),
    welfareRecords: createLargeDemoWelfareRecords(people, anchor)
  };
}

/**
 * Browser-only examples connected exclusively to the seeded hosted directory.
 * No people are created and an empty or sparse directory simply produces fewer
 * linked rows, never placeholder identities.
 */
export function createHostedDirectorySampleData(people: Person[], anchor = todayIso()) {
  const hostedPeople = people.filter(
    (person) => person.recordState === 'active' && person.id.startsWith(HOSTED_DEMO_PERSON_PREFIX)
  );

  return {
    attendanceEvents: createLargeDemoAttendanceEvents(hostedPeople, anchor).map((event) => ({
      ...event,
      id: `hosted-sample-${event.id}`,
      label: event.label.replace(/ · local demo \d+$/, ''),
      leader: 'Service team',
      sampleSource: 'hosted-directory' as const,
      history: event.history.map((entry) => ({
        ...entry,
        note: 'Attendance event prepared for the connected directory.'
      }))
    })),
    welfareRecords: createLargeDemoWelfareRecords(hostedPeople, anchor).map((record) => ({
      ...record,
      id: `hosted-sample-${record.id}`,
      title: record.title,
      note: 'Recorded for the connected directory.',
      sampleSource: 'hosted-directory' as const,
      payments: record.payments.map((payment) => ({
        ...payment,
        id: `hosted-sample-${payment.id}`
      }))
    }))
  };
}
