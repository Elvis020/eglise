import { describe, expect, it } from 'vitest';

import {
  createDemoAttendanceEvents,
  createDemoWelfareRecords,
  createHostedDirectorySampleData,
  createLargeDemoData,
  HOSTED_DEMO_PERSON_PREFIX,
  LARGE_DEMO_ATTENDANCE_EVENT_COUNT,
  LARGE_DEMO_PERSON_COUNT,
  LARGE_DEMO_WELFARE_RECORD_COUNT
} from '$lib/demo-data';
import { initialPeople } from '$lib/domain';
import { buildAttendanceReport } from '$lib/reports';
import { scheduleDates, welfareTotals } from '$lib/welfare';
import { validDate } from '$lib/calendar-period';

const ids = new Set(initialPeople.map((person) => person.id));

// Exercise calendar boundaries as well as an ordinary demo day.
for (const anchor of ['2026-10-13', '2027-01-01', '2028-02-29']) {
  describe(`connected demo data at ${anchor}`, () => {
    it('links events to directory people and derives distinct report totals', () => {
      const events = createDemoAttendanceEvents(anchor);
      const report = buildAttendanceReport(events, 'month', anchor);
      const currentWeek = buildAttendanceReport(events, 'week', anchor);

      expect(events).toHaveLength(20);
      expect(new Set(events.map((event) => event.id)).size).toBe(events.length);
      expect(currentWeek.distinctPeople).toBeGreaterThan(0);
      expect(report.distinctPeople).toBe(
        new Set(report.events.flatMap((event) => event.attendeeIds)).size
      );
      expect(events.some((event) => event.date.slice(0, 4) < anchor.slice(0, 4))).toBe(true);
      expect(events.some((event) => event.status === 'complete')).toBe(true);
      expect(events.some((event) => event.status === 'open')).toBe(true);
      expect(events.reduce((sum, event) => sum + event.attendeeIds.length, 0)).toBeGreaterThan(
        ids.size
      );

      for (const event of events) {
        expect(validDate(event.date)).toBe(true);
        expect(event.date <= anchor).toBe(true);
        expect(event.attendeeIds.length).toBeGreaterThan(1);
        expect(new Set(event.attendeeIds).size).toBe(event.attendeeIds.length);
        expect(event.attendeeIds.every((id) => ids.has(id))).toBe(true);
      }
    });

    it('links welfare to attendees with valid schedules and all payment states', () => {
      const records = createDemoWelfareRecords(anchor);
      const attendees = new Set(
        createDemoAttendanceEvents(anchor).flatMap((event) => event.attendeeIds)
      );
      const totals = welfareTotals(records, anchor);

      expect(records).toHaveLength(11);
      expect(new Set(records.map((record) => record.category)).size).toBe(3);
      expect(totals.paid).toBeGreaterThan(0);
      expect(totals.outstanding).toBeGreaterThan(0);
      expect(totals.upcoming).toBeGreaterThan(0);

      for (const record of records) {
        expect(ids.has(record.personId) && attendees.has(record.personId)).toBe(true);
        if (record.recurrence) {
          expect(record.payments.map((payment) => payment.dueDate)).toEqual(
            scheduleDates(record.startDate, record.endDate, record.recurrence)
          );
        }
        for (const payment of record.payments) {
          expect(validDate(payment.dueDate)).toBe(true);
          expect(Number.isSafeInteger(payment.amount) && payment.amount > 0).toBe(true);
          expect(payment.paidOn === null || payment.paidOn <= anchor).toBe(true);
        }
      }
    });

    it('returns fresh independent fixtures on reload', () => {
      const events = createDemoAttendanceEvents(anchor);
      const records = createDemoWelfareRecords(anchor);

      events[0].attendeeIds.length = 0;
      records[0].payments[0].amount = 0;
      expect(createDemoAttendanceEvents(anchor)[0].attendeeIds.length).toBeGreaterThan(0);
      expect(createDemoWelfareRecords(anchor)[0].payments[0].amount).toBeGreaterThan(0);
    });
  });
}

describe('large local demo data', () => {
  const anchor = '2026-11-28';

  it('provides 5,000 unique searchable people and linked high-volume history', () => {
    const demo = createLargeDemoData(anchor);
    const ids = new Set(demo.people.map((person) => person.id));
    const checkIns = demo.attendanceEvents.reduce(
      (total, event) => total + event.attendeeIds.length,
      0
    );

    expect(demo.people).toHaveLength(LARGE_DEMO_PERSON_COUNT);
    expect(ids.size).toBe(LARGE_DEMO_PERSON_COUNT);
    expect(new Set(demo.people.map((person) => person.name)).size).toBe(LARGE_DEMO_PERSON_COUNT);
    expect(demo.people.find((person) => person.name.includes('Demo 5000'))?.id).toBe(
      'demo-person-5000'
    );
    expect(new Set(demo.people.map((person) => person.kind))).toEqual(
      new Set(['person', 'visitor', 'first-timer'])
    );
    expect(demo.attendanceEvents).toHaveLength(LARGE_DEMO_ATTENDANCE_EVENT_COUNT);
    expect(checkIns).toBeGreaterThan(50_000);

    for (const event of demo.attendanceEvents) {
      expect(new Set(event.attendeeIds).size).toBe(event.attendeeIds.length);
      expect(event.attendeeIds.every((id) => ids.has(id))).toBe(true);
    }
  });

  it('keeps attendance calendar-aware and welfare schedules valid', () => {
    const demo = createLargeDemoData(anchor);
    const welfare = welfareTotals(demo.welfareRecords, anchor);
    const eventDates = demo.attendanceEvents.map((event) => event.date);
    const peopleIds = new Set(demo.people.map((person) => person.id));
    const currentWeek = buildAttendanceReport(demo.attendanceEvents, 'week', anchor);

    expect(Math.min(...eventDates.map((date) => Number(date.slice(0, 4))))).toBeLessThanOrEqual(
      2022
    );
    expect(eventDates.filter((date) => date.slice(0, 7) === anchor.slice(0, 7))).not.toHaveLength(
      0
    );
    expect(currentWeek.events).not.toHaveLength(0);
    expect(demo.welfareRecords).toHaveLength(LARGE_DEMO_WELFARE_RECORD_COUNT);
    expect(welfare.paid).toBeGreaterThan(0);
    expect(welfare.outstanding).toBeGreaterThan(0);
    expect(welfare.upcoming).toBeGreaterThan(0);

    for (const record of demo.welfareRecords) {
      expect(validDate(record.startDate) && validDate(record.endDate)).toBe(true);
      expect(peopleIds.has(record.personId)).toBe(true);
      if (record.recurrence) {
        expect(record.payments.map((payment) => payment.dueDate)).toEqual(
          scheduleDates(record.startDate, record.endDate, record.recurrence)
        );
      }

      expect(
        record.payments.every((payment) => payment.paidOn === null || payment.paidOn <= anchor)
      ).toBe(true);
    }
  });

  it('returns independent large fixture instances for client navigation', () => {
    const first = createLargeDemoData(anchor);

    first.people[0].name = 'Changed';
    first.attendanceEvents[0].attendeeIds.length = 0;
    first.welfareRecords[0].payments[0].amount = 0;

    const next = createLargeDemoData(anchor);

    expect(next.people[0].name).not.toBe('Changed');
    expect(next.attendanceEvents[0].attendeeIds.length).toBeGreaterThan(0);
    expect(next.welfareRecords[0].payments[0].amount).toBeGreaterThan(0);
  });
});

describe('hosted directory sample activity', () => {
  it('uses only active hosted identities and remains safe for sparse or empty directories', () => {
    const hostedPeople = initialPeople.slice(0, 3).map((person, index) => ({
      ...person,
      id: `${HOSTED_DEMO_PERSON_PREFIX}${index + 1}`
    }));
    const sample = createHostedDirectorySampleData(hostedPeople, '2026-11-28');
    const hostedIds = new Set(hostedPeople.map((person) => person.id));

    expect(sample.attendanceEvents).toHaveLength(LARGE_DEMO_ATTENDANCE_EVENT_COUNT);
    expect(sample.welfareRecords).toHaveLength(LARGE_DEMO_WELFARE_RECORD_COUNT);
    expect(new Set(sample.attendanceEvents.map((event) => event.id)).size).toBe(
      sample.attendanceEvents.length
    );
    expect(
      sample.attendanceEvents.every((event) => event.sampleSource === 'hosted-directory')
    ).toBe(true);
    expect(sample.attendanceEvents.every((event) => !event.label.includes('demo'))).toBe(true);
    expect(sample.attendanceEvents.every((event) => event.leader === 'Service team')).toBe(true);
    expect(
      sample.attendanceEvents.every(
        (event) =>
          event.history[0]?.note === 'Attendance event prepared for the connected directory.'
      )
    ).toBe(true);
    expect(sample.welfareRecords.every((record) => !record.title.startsWith('Sample — '))).toBe(
      true
    );
    expect(
      sample.attendanceEvents.every(
        (event) =>
          new Set(event.attendeeIds).size === event.attendeeIds.length &&
          event.attendeeIds.every((id) => hostedIds.has(id))
      )
    ).toBe(true);
    expect(sample.welfareRecords.every((record) => hostedIds.has(record.personId))).toBe(true);
    expect(createHostedDirectorySampleData([], '2026-11-28')).toEqual({
      attendanceEvents: [],
      welfareRecords: []
    });
  });
});
