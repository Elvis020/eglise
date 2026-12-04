import { validDate } from './calendar-period';

export type TitheRow = { date: string; amount: number; rowNumber: number };

function parseDate(value: unknown): string | null {
  if (value instanceof Date && Number.isFinite(value.getTime())) {
    return value.toISOString().slice(0, 10);
  }

  if (typeof value !== 'string') return null;

  const text = value.trim();
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(text);
  const date = match ? `${match[3]}-${match[2]}-${match[1]}` : text;

  return validDate(date) ? date : null;
}

function parseAmount(value: unknown): number | null {
  if (typeof value !== 'number' && typeof value !== 'string') return null;

  const text = String(value).trim();
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(text);

  if (!match) return null;

  const amount = Number(match[1]) * 100 + Number((match[2] ?? '').padEnd(2, '0'));

  return Number.isSafeInteger(amount) && amount > 0 ? amount : null;
}

export function previewTitheRows(sheet: unknown[][], dateColumn: number, amountColumn: number) {
  const rows: TitheRow[] = [];
  const invalidRows: number[] = [];
  let total = 0;

  sheet.slice(1).forEach((cells, index) => {
    if (cells.every((cell) => cell == null || String(cell).trim() === '')) return;

    const date = parseDate(cells[dateColumn]);
    const amount = parseAmount(cells[amountColumn]);

    if (!date || amount === null || !Number.isSafeInteger(total + amount)) {
      invalidRows.push(index + 2);

      return;
    }

    total += amount;
    rows.push({ date, amount, rowNumber: index + 2 });
  });

  return { rows, invalidRows };
}
