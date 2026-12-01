import { get } from 'svelte/store';
import { beforeEach, describe, expect, it } from 'vitest';

import {
  addV2AttendanceEntry,
  createSampleV2Attendance,
  filterV2Attendance,
  summarizeV2Attendance,
  v2AttendanceEntries
} from '../src/lib/v2-attendance';

describe('v2-attendance', () => {
  beforeEach(() => {
    v2AttendanceEntries.set(createSampleV2Attendance('2026-11-30'));
  });

  it('records Word Digest class attendance with facilitator and custom service name', () => {
    const initialCount = get(v2AttendanceEntries).length;
    const created = addV2AttendanceEntry(
      {
        attendeeIds: [],
        date: '2026-11-29',
        facilitator: 'Kofi Mensah',
        headcount: 18,
        kind: 'word-digest',
        midweekChannel: null,
        note: 'Great discussion',
        serviceDay: 'sunday',
        serviceName: 'First service English',
        venue: 'Room 4',
        wordDigestClass: 'assimilation'
      },
      '2026-11-30'
    );

    expect(created.wordDigestClass).toBe('assimilation');
    expect(created.facilitator).toBe('Kofi Mensah');
    expect(get(v2AttendanceEntries)).toHaveLength(initialCount + 1);
  });

  it('requires facilitator and class for Word Digest and channel for Mid-Week Bible study', () => {
    expect(() =>
      addV2AttendanceEntry(
        {
          attendeeIds: [],
          date: '2026-11-29',
          facilitator: '',
          headcount: 10,
          kind: 'word-digest',
          midweekChannel: null,
          note: '',
          serviceDay: 'sunday',
          serviceName: 'First service English',
          venue: 'Room 1',
          wordDigestClass: 'first-timers'
        },
        '2026-11-30'
      )
    ).toThrow(/facilitator/i);

    expect(() =>
      addV2AttendanceEntry(
        {
          attendeeIds: [],
          date: '2026-11-25',
          facilitator: '',
          headcount: 12,
          kind: 'midweek-bible-study',
          midweekChannel: null,
          note: '',
          serviceDay: 'mid-week',
          serviceName: 'Wednesday Bible Study',
          venue: 'Spintex Home Cell',
          wordDigestClass: null
        },
        '2026-11-30'
      )
    ).toThrow(/Mid-Week Bible study/i);
  });

  it('summarises Sunday services, all six Word Digest classes, Mid-Week channels, and Friday totals', () => {
    const summary = summarizeV2Attendance(get(v2AttendanceEntries));

    expect(summary.sundayServicesTotal).toBe(215 + 148 + 184);
    expect(summary.wordDigestTotal).toBe(14 + 22 + 19 + 17 + 25 + 28);
    expect(summary.wordDigestByClass['first-timers']).toBe(14);
    expect(summary.wordDigestByClass.assimilation).toBe(19);
    expect(summary.wordDigestByClass.growth).toBe(28);
    expect(summary.midweekTotal).toBe(68 + 42 + 24 + 35 + 16);
    expect(summary.midweekByChannel.gadels).toBe(24);
    expect(summary.midweekByChannel['home-location']).toBe(16);
    expect(summary.fridayTotal).toBe(96);
  });

  it('filters attendance entries by service day, type, and search text', () => {
    const filtered = filterV2Attendance(get(v2AttendanceEntries), {
      anchor: '2026-11-29',
      kind: 'midweek-bible-study',
      period: 'month',
      query: 'gadels',
      serviceDay: 'mid-week'
    });

    expect(filtered).toHaveLength(1);
    expect(filtered[0]?.midweekChannel).toBe('gadels');
  });
});
