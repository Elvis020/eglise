import { expect, it } from 'vitest';
import { summarizePilotWelfare } from '../src/lib/pilot-welfare-summary';
import type { WelfareRecord } from '../src/lib/welfare';

it('filters paid by paid date and unpaid by due date and keeps categories separate', () => {
  const base: WelfareRecord = {
    id: '1',
    category: 'recurring-support',
    personId: 'private',
    title: 'private',
    note: 'private',
    recurrence: 'monthly',
    startDate: '2026-01-01',
    endDate: '2026-12-31',
    payments: [
      { id: 'a', dueDate: '2026-01-01', paidOn: '2026-02-01', amount: 100 },
      { id: 'b', dueDate: '2026-02-02', paidOn: null, amount: 200 },
      { id: 'c', dueDate: '2026-02-20', paidOn: null, amount: 300 },
      { id: 'd', dueDate: '2026-02-01', paidOn: '2026-03-01', amount: 400 }
    ]
  };
  const summary = summarizePilotWelfare(
    [base, { ...base, category: 'contributions' }],
    { start: '2026-02-01', end: '2026-02-28' },
    '2026-02-10'
  );

  expect(summary['recurring-support']).toEqual({
    paid: { amount: 100, count: 1, dates: ['2026-02-01'] },
    outstanding: { amount: 200, count: 1, dates: ['2026-02-02'] },
    upcoming: { amount: 300, count: 1, dates: ['2026-02-20'] }
  });
  expect(summary['emergency-assistance'].paid.count).toBe(0);
  expect(JSON.stringify(summary)).not.toContain('private');
});
