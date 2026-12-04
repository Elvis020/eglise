import { paymentStatus, type WelfareRecord } from './welfare';

type PaymentSummary = { amount: number; count: number; dates: string[] };
type SupportSummary = Record<'paid' | 'outstanding' | 'upcoming', PaymentSummary>;

function emptySummary(): SupportSummary {
  return {
    paid: { amount: 0, count: 0, dates: [] },
    outstanding: { amount: 0, count: 0, dates: [] },
    upcoming: { amount: 0, count: 0, dates: [] }
  };
}

export function summarizePilotWelfare(
  records: WelfareRecord[],
  range: { start: string; end: string },
  today: string
): Record<'recurring-support' | 'emergency-assistance', SupportSummary> {
  const result = { 'recurring-support': emptySummary(), 'emergency-assistance': emptySummary() };

  for (const record of records) {
    if (record.category === 'contributions') continue;

    for (const payment of record.payments) {
      const date = payment.paidOn ?? payment.dueDate;

      if (date < range.start || date > range.end) continue;

      const summary = result[record.category][paymentStatus(payment, today)];

      summary.amount += payment.amount;
      summary.count += 1;
      summary.dates.push(date);
    }
  }

  for (const category of Object.values(result)) {
    for (const summary of Object.values(category)) summary.dates.sort();
  }

  return result;
}
