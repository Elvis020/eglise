import { get } from 'svelte/store';
import { beforeEach, describe, expect, it } from 'vitest';

import {
  addOfferingRecord,
  createSampleOfferings,
  filterOfferings,
  offeringRecords,
  summarizeOfferings
} from '../src/lib/offerings';

describe('offerings', () => {
  beforeEach(() => {
    offeringRecords.set(createSampleOfferings('2026-11-30'));
  });

  it('records valid Sunday, Mid-Week, and Friday offerings with custom service names', () => {
    const initialCount = get(offeringRecords).length;
    const created = addOfferingRecord(
      {
        amount: 25050,
        category: 'project-offering',
        date: '2026-11-29',
        note: 'Youth hall roofing',
        serviceDay: 'sunday',
        serviceName: 'First service English'
      },
      '2026-11-30'
    );

    expect(created.serviceName).toBe('First service English');
    expect(created.amount).toBe(25050);
    expect(get(offeringRecords)).toHaveLength(initialCount + 1);
  });

  it('rejects future dates, empty service names, and non-positive amounts', () => {
    expect(() =>
      addOfferingRecord(
        {
          amount: 1000,
          category: 'service-offering',
          date: '2026-12-01',
          note: '',
          serviceDay: 'sunday',
          serviceName: 'Second service'
        },
        '2026-11-30'
      )
    ).toThrow(/future date/i);

    expect(() =>
      addOfferingRecord(
        {
          amount: 1000,
          category: 'service-offering',
          date: '2026-11-29',
          note: '',
          serviceDay: 'sunday',
          serviceName: '   '
        },
        '2026-11-30'
      )
    ).toThrow(/service name/i);

    expect(() =>
      addOfferingRecord(
        {
          amount: 0,
          category: 'service-offering',
          date: '2026-11-29',
          note: '',
          serviceDay: 'friday',
          serviceName: 'Friday Prayer'
        },
        '2026-11-30'
      )
    ).toThrow(/positive amount/i);
  });

  it('filters by service day, offering category, and search query within a period', () => {
    const records = get(offeringRecords);
    const sundayWelfare = filterOfferings(records, {
      anchor: '2026-11-29',
      category: 'welfare-offering',
      period: 'month',
      query: 'english',
      serviceDay: 'sunday'
    });

    expect(sundayWelfare).toHaveLength(1);
    expect(sundayWelfare[0]?.serviceName).toBe('First service English');
  });

  it('summarises totals separately by offering category and by service', () => {
    const summary = summarizeOfferings(get(offeringRecords));

    expect(summary.total).toBe(485000 + 142000 + 312500 + 265000 + 94000 + 118500);
    expect(summary.byCategory['service-offering']).toBe(485000 + 312500 + 94000 + 118500);
    expect(summary.byCategory['welfare-offering']).toBe(142000);
    expect(summary.byCategory['project-offering']).toBe(265000);

    const englishFirst = summary.byService.find(
      (item) => item.serviceName === 'First service English'
    );

    expect(englishFirst).toMatchObject({
      regular: 485000,
      total: 627000,
      welfare: 142000
    });
  });
});
