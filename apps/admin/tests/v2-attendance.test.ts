import { get } from 'svelte/store';
import { beforeEach, describe, expect, it } from 'vitest';

import {
  addV2AttendanceEntry,
  addV2AttendanceLocation,
  createSampleV2Attendance,
  defaultV2AttendanceLocations,
  entryWordDigestCount,
  filterV2Attendance,
  summarizeV2Attendance,
  v2AttendanceEntries,
  v2AttendanceLocations
} from '../src/lib/v2-attendance';

describe('v2-attendance', () => {
  beforeEach(() => {
    v2AttendanceLocations.set([...defaultV2AttendanceLocations]);
    v2AttendanceEntries.set(createSampleV2Attendance('2026-11-30'));
  });

  it('records service attendance with separate location, group, attendees, and Word Digest sessions', () => {
    const initialCount = get(v2AttendanceEntries).length;
    const customLocation = addV2AttendanceLocation('Tema Branch');
    const created = addV2AttendanceEntry(
      {
        attendeeIds: ['person-1', 'person-2'],
        date: '2026-11-29',
        group: 'adults',
        headcount: 85,
        location: customLocation,
        note: 'Great service',
        serviceDay: 'sunday',
        serviceName: 'First service English',
        wordDigestSessions: [
          {
            attendeeIds: ['person-6'],
            facilitator: 'Ama',
            headcount: 23,
            wordDigestClass: 'first-timers'
          },
          {
            attendeeIds: ['person-3'],
            facilitator: 'Joe',
            headcount: 39,
            wordDigestClass: 'experience'
          }
        ]
      },
      '2026-11-30'
    );

    expect(created.location).toBe('Tema Branch');
    expect(created.group).toBe('adults');
    expect(created.attendeeIds).toEqual(['person-1', 'person-2']);
    expect(entryWordDigestCount(created)).toBe(62);
    expect(get(v2AttendanceLocations)).toContain('Tema Branch');
    expect(get(v2AttendanceEntries)).toHaveLength(initialCount + 1);
  });

  it('requires a facilitator name when a Word Digest session has attendance', () => {
    expect(() =>
      addV2AttendanceEntry(
        {
          attendeeIds: [],
          date: '2026-11-29',
          group: 'adults',
          headcount: 40,
          location: 'Main Auditorium',
          note: '',
          serviceDay: 'sunday',
          serviceName: 'First service English',
          wordDigestSessions: [
            {
              attendeeIds: [],
              facilitator: '',
              headcount: 10,
              wordDigestClass: 'first-timers'
            }
          ]
        },
        '2026-11-30'
      )
    ).toThrow(/facilitator/i);
  });

  it('summarises Sunday services, Word Digest classes, Mid-Week, Friday, and group totals', () => {
    const summary = summarizeV2Attendance(get(v2AttendanceEntries));

    expect(summary.sundayServicesTotal).toBe(215 + 48 + 148 + 184);
    expect(summary.wordDigestTotal).toBe(23 + 39 + 45 + 17 + 25 + 28);
    expect(summary.wordDigestByClass['first-timers']).toBe(23);
    expect(summary.wordDigestByClass.experience).toBe(39);
    expect(summary.wordDigestByClass.assimilation).toBe(45);
    expect(summary.midweekTotal).toBe(110 + 24);
    expect(summary.fridayTotal).toBe(96);
    expect(summary.groupTotals.adults).toBe(215 + 148 + 184 + 110 + 96);
    expect(summary.groupTotals.gadel).toBe(48 + 24);
  });

  it('filters attendance entries by service day, group, and search text', () => {
    const filtered = filterV2Attendance(get(v2AttendanceEntries), {
      anchor: '2026-11-29',
      group: 'gadel',
      period: 'month',
      query: 'gadel hall',
      serviceDay: 'mid-week'
    });

    expect(filtered).toHaveLength(1);
    expect(filtered[0].location).toBe('Gadel Hall');
    expect(filtered[0].group).toBe('gadel');
  });
});
