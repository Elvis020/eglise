<script lang="ts">
  import { page } from '$app/state';
  import { calendarBounds, calendarSelection } from '$lib/calendar-period';
  import CalendarPeriodFilter from '$lib/components/CalendarPeriodFilter.svelte';
  import EgliseSelect from '$lib/components/EgliseSelect.svelte';
  import V2ComingSoonPage from '$lib/components/v2/V2ComingSoonPage.svelte';
  import {
    PEOPLE_IMPORT_MAX_FILE_SIZE_BYTES,
    PEOPLE_IMPORT_MAX_ROWS
  } from '$lib/imports/people-import-definition';
  import { previewTitheRows, type TitheRow } from '$lib/tithe-preview';
  import { money } from '$lib/welfare';
  import { v2ComingSoonContent } from '$lib/v2-navigation';
  import { activeV2Role } from '$lib/v2-roles';

  const content = $derived(v2ComingSoonContent(page.url.pathname));
  let sheet: unknown[][] | null = null;
  let columns = $state<{ label: string; value: string }[]>([]);
  let dateColumn = $state('');
  let amountColumn = $state('');
  let rows = $state<TitheRow[] | null>(null);
  let invalidRows = $state<number[]>([]);
  let errorMessage = $state('');
  let loading = $state(false);
  const selection = $derived(calendarSelection(page.url.searchParams));
  const bounds = $derived(calendarBounds(selection.period, selection.anchor));
  const filtered = $derived(
    (rows ?? []).filter((row) => row.date >= bounds.start && row.date <= bounds.end)
  );
  const groups = $derived.by(() => {
    const dates = new Map<string, { count: number; total: number }>();

    for (const row of filtered) {
      const group = dates.get(row.date) ?? { count: 0, total: 0 };

      group.count += 1;
      group.total += row.amount;
      dates.set(row.date, group);
    }

    const months = new Map<string, { date: string; count: number; total: number }[]>();

    for (const [date, group] of [...dates.entries()].sort(([a], [b]) => b.localeCompare(a))) {
      const month = date.slice(0, 7);
      const entries = months.get(month) ?? [];

      entries.push({ date, ...group });
      months.set(month, entries);
    }

    return [...months.entries()];
  });
  const total = $derived(filtered.reduce((sum, row) => sum + row.amount, 0));

  function columnName(index: number): string {
    let value = index + 1;
    let name = '';

    while (value > 0) {
      value -= 1;
      name = String.fromCharCode(65 + (value % 26)) + name;
      value = Math.floor(value / 26);
    }

    return name;
  }

  function clearPreview(): void {
    sheet = null;
    columns = [];
    dateColumn = '';
    amountColumn = '';
    rows = null;
    invalidRows = [];
    errorMessage = '';
  }

  async function chooseFile(event: Event): Promise<void> {
    const input = event.currentTarget as HTMLInputElement;
    const file = input.files?.[0];

    clearPreview();
    input.value = '';
    if (!file) return;
    if (!file.name.toLowerCase().endsWith('.xlsx')) {
      errorMessage = 'Choose an .xlsx workbook.';

      return;
    }
    if (file.size > PEOPLE_IMPORT_MAX_FILE_SIZE_BYTES) {
      errorMessage = 'Choose a workbook no larger than 2 MB.';

      return;
    }

    loading = true;
    try {
      const { readSheet } = await import('read-excel-file/browser');
      const parsed = await readSheet(file, 1);

      if (!parsed || parsed.length < 2)
        throw new Error('The first worksheet needs a header row and at least one data row.');
      if (parsed.length - 1 > PEOPLE_IMPORT_MAX_ROWS)
        throw new Error(`The first worksheet exceeds ${PEOPLE_IMPORT_MAX_ROWS} data rows.`);
      const width = Math.max(...parsed.map((row) => row.length));

      if (width < 2 || width > 100)
        throw new Error('The first worksheet must have between 2 and 100 columns.');
      sheet = parsed;
      columns = [
        { label: 'Choose a column', value: '' },
        ...Array.from({ length: width }, (_, index) => ({
          label: `Column ${columnName(index)}`,
          value: String(index)
        }))
      ];
    } catch (error) {
      errorMessage = error instanceof Error ? error.message : 'Could not read this workbook.';
    } finally {
      loading = false;
    }
  }

  function createPreview(): void {
    if (!sheet || dateColumn === '' || amountColumn === '' || dateColumn === amountColumn) {
      errorMessage = 'Choose two different columns for the date and amount.';

      return;
    }

    const result = previewTitheRows(sheet, Number(dateColumn), Number(amountColumn));

    rows = result.rows;
    invalidRows = result.invalidRows;
    sheet = null;
    columns = [];
    errorMessage = '';
  }
</script>

<svelte:head><title>Tithe | Eglise</title></svelte:head>

{#if $activeV2Role === 'owner'}
  <section class="page workflow-page tithe-overview">
    <header class="page-head">
      <div>
        <p class="eyebrow">Finance</p>
        <h1>Tithe</h1>
        <p class="page-intro">Review a local summary of the church's separate tithe ledger.</p>
      </div>
    </header>
    <section class="tithe-source" aria-labelledby="source-heading">
      <h2 id="source-heading">Local spreadsheet preview</h2>
      <p>
        Preview dates and amounts from an .xlsx file on this device. The file is not uploaded or
        saved, and names are not shown.
      </p>
      <p>
        The first worksheet is read; its first row is treated as headings. Use up to 500 data rows
        and 2 MB. Dates must be Excel dates, YYYY-MM-DD or DD/MM/YYYY; amounts must be positive GHS
        values with at most two decimal places.
      </p>
      <label class="file-label" for="tithe-file">Choose spreadsheet</label>
      <input id="tithe-file" type="file" accept=".xlsx" onchange={chooseFile} disabled={loading} />
      {#if loading}<p>Reading spreadsheet…</p>{/if}
      {#if errorMessage}<p class="error" role="alert">{errorMessage}</p>{/if}
      {#if columns.length}
        <p>Refer to the spreadsheet's column letters to choose the fields.</p>
        <div class="mapping">
          <div class="field">
            <label for="tithe-date">Date column</label><EgliseSelect
              id="tithe-date"
              bind:value={dateColumn}
              options={columns}
            />
          </div>
          <div class="field">
            <label for="tithe-amount">Amount column (GHS)</label><EgliseSelect
              id="tithe-amount"
              bind:value={amountColumn}
              options={columns}
            />
          </div>
        </div>
        <button class="button primary" type="button" onclick={createPreview}>Preview totals</button>
      {/if}
    </section>
    {#if rows !== null}
      <section aria-labelledby="preview-heading">
        <div class="preview-head">
          <div>
            <p class="eyebrow">Local preview</p>
            <h2 id="preview-heading">Receipts by date</h2>
          </div>
          <button class="button secondary" type="button" onclick={clearPreview}
            >Clear preview</button
          >
        </div>
        {#if invalidRows.length}
          <p class="error" role="alert">
            {invalidRows.length}
            {invalidRows.length === 1 ? 'row could' : 'rows could'} not be interpreted: {invalidRows.join(
              ', '
            )}. Check dates and amounts in the spreadsheet, then choose the corrected file again.
            Totals are unavailable until all rows are valid.
          </p>
        {:else if rows.length === 0}
          <p>No data rows found. Check the worksheet and try again.</p>
        {:else}
          <CalendarPeriodFilter compact />
          {#if filtered.length}
            <p class="total">
              <span class="money-value">{money(total)}</span>
              <span class="row-count"
                >· {filtered.length} {filtered.length === 1 ? 'row' : 'rows'} in this period</span
              >
            </p>
            <div class="dates">
              {#each groups as [month, entries] (month)}
                <details>
                  <summary
                    ><strong>{month}</strong><span
                      >{entries.reduce((sum, entry) => sum + entry.count, 0)} rows ·
                      <span class="money-value"
                        >{money(entries.reduce((sum, entry) => sum + entry.total, 0))}</span
                      ></span
                    ></summary
                  >
                  {#each entries as entry (entry.date)}
                    <div>
                      <span>{entry.date}</span><span
                        >{entry.count} {entry.count === 1 ? 'row' : 'rows'}</span
                      ><span class="money-value">{money(entry.total)}</span>
                    </div>
                  {/each}
                </details>
              {/each}
            </div>
          {:else}<p>
              No rows in this period. Choose another period to review the spreadsheet.
            </p>{/if}
        {/if}
      </section>
    {:else if !columns.length}
      <section>
        <h2>Receipts unavailable</h2>
        <p>No ledger is open. This does not mean receipts were zero.</p>
      </section>
    {/if}
  </section>
{:else}
  <V2ComingSoonPage
    description={content.description}
    eyebrow={content.eyebrow}
    highlights={content.highlights}
    icon={content.icon}
    title={content.title}
  />
{/if}

<style>
  .tithe-overview > *,
  .tithe-source,
  .mapping > * {
    min-width: 0;
  }
  input[type='file'] {
    max-width: 100%;
    width: 100%;
  }
  .tithe-overview {
    display: grid;
    gap: 24px;
    align-content: start;
  }
  .tithe-source {
    padding: 20px;
    border: 1px solid var(--border);
    border-radius: 12px;
    background: var(--surface-raised);
  }
  h2 {
    margin: 0 0 8px;
    font: 400 22px/1.2 var(--font-display);
  }
  p {
    line-height: 1.5;
  }
  .tithe-source p,
  section > p {
    color: var(--text-secondary);
  }
  .file-label {
    display: block;
    margin: 16px 0 8px;
    font-weight: 600;
  }
  .mapping {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 16px;
    max-width: 40rem;
    margin: 16px 0;
  }
  .preview-head {
    display: flex;
    justify-content: space-between;
    align-items: start;
    gap: 16px;
    margin-bottom: 16px;
  }
  .total {
    font-size: 24px;
  }
  .row-count {
    font-size: 14px;
    font-weight: 400;
  }
  .dates {
    border: 1px solid var(--border);
    border-radius: 12px;
    background: var(--surface-raised);
  }
  .dates div {
    display: grid;
    grid-template-columns: 1fr 1fr auto;
    gap: 12px;
    padding: 14px 16px;
  }
  .dates summary {
    display: flex;
    justify-content: space-between;
    gap: 12px;
    padding: 14px 16px;
    cursor: pointer;
  }
  .dates details + details,
  .dates details div {
    border-top: 1px solid var(--border);
  }
  .dates div + div {
    border-top: 1px solid var(--border);
  }
  .error {
    color: var(--danger) !important;
  }
  @media (max-width: 960px) {
    .mapping {
      grid-template-columns: 1fr;
    }
  }
</style>
