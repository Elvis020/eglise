import { describe, expect, it } from 'vitest';
import { createCurrentV2Attendance, createSampleV2Attendance } from '../src/lib/v2-attendance';
import { createV2SampleOfferings } from '../src/lib/offerings';
import { serviceBreakdown, summarizeServiceReport } from '../src/lib/v2-service-report';

describe('service report', () => {
  it('keeps Word Digest first-timer counts separate from service attendance', () => {
    const entries = createSampleV2Attendance('2026-09-07').filter(
      (entry) => entry.serviceDay === 'sunday'
    );
    const summary = summarizeServiceReport(entries);

    expect(summary.attendance).toBe(595);
    expect(summary.firstTimers).toBe(23);
    expect(summary.wordDigest).toBe(177);
  });

  it('groups the recorded location and group or custom service name without inventing categories', () => {
    const entries = createSampleV2Attendance('2026-09-07');
    const midweek = serviceBreakdown(
      entries.filter((entry) => entry.serviceDay === 'mid-week'),
      'mid-week'
    );
    const friday = serviceBreakdown(
      entries.filter((entry) => entry.serviceDay === 'friday'),
      'friday'
    );

    expect(midweek.map((item) => [item.location, item.group, item.count])).toEqual([
      ['Gadel Hall', 'gadel', 24],
      ['Main Auditorium', 'adults', 110]
    ]);
    expect(friday.map((item) => [item.serviceName, item.count])).toEqual([
      ['Friday Prayer Service', 96]
    ]);
  });

  it('keeps generated service dates on their actual weekday across month boundaries', () => {
    const records = [
      ...createCurrentV2Attendance('2026-12-03'),
      ...createV2SampleOfferings('2026-12-03')
    ];
    const days = { sunday: 0, 'mid-week': 3, friday: 5 };

    for (const record of records) {
      expect(new Date(`${record.date}T12:00:00Z`).getUTCDay()).toBe(days[record.serviceDay]);
    }
  });

  it('reports an unrecorded first-timers class as unknown', () => {
    const entries = createSampleV2Attendance('2026-09-07').filter(
      (entry) => entry.serviceDay === 'friday'
    );

    expect(summarizeServiceReport(entries).firstTimers).toBeNull();
    expect(summarizeServiceReport([])).toEqual({
      attendance: 0,
      firstTimers: null,
      wordDigest: null
    });
  });
});
