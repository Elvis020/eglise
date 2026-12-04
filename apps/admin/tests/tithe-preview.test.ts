import { describe, expect, it } from 'vitest';
import { previewTitheRows } from '../src/lib/tithe-preview';

describe('local tithe preview', () => {
  it('uses only mapped columns and converts amounts to exact pesewas', () => {
    const result = previewTitheRows(
      [
        ['Name', 'Date', 'Amount'],
        ['Private name', '2026-12-01', '12.05'],
        ['Another name', '02/12/2026', 10.5]
      ],
      1,
      2
    );

    expect(result).toEqual({
      rows: [
        { date: '2026-12-01', amount: 1205, rowNumber: 2 },
        { date: '2026-12-02', amount: 1050, rowNumber: 3 }
      ],
      invalidRows: []
    });
    expect(JSON.stringify(result)).not.toContain('name');
  });

  it('reports ambiguous dates, missing amounts and excess precision', () => {
    const result = previewTitheRows(
      [
        ['Date', 'Amount'],
        ['12/31/2026', '1'],
        ['2026-12-01', '1.001'],
        ['2026-12-02', null],
        [null, null],
        ['2026-12-03', '2.50']
      ],
      0,
      1
    );

    expect(result.invalidRows).toEqual([2, 3, 4]);
    expect(result.rows).toEqual([{ date: '2026-12-03', amount: 250, rowNumber: 6 }]);
  });
});
