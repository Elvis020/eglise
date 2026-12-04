<script lang="ts">
  import { untrack } from 'svelte';
  import IconCheck from '@tabler/icons-svelte-runes/icons/check';
  import IconX from '@tabler/icons-svelte-runes/icons/x';
  import Breadcrumbs from '$lib/components/Breadcrumbs.svelte';
  import EgliseDatePicker from '$lib/components/EgliseDatePicker.svelte';
  import EgliseSelect from '$lib/components/EgliseSelect.svelte';
  import { todayIso } from '$lib/calendar-period';
  import {
    offeringCategories,
    offeringServiceDays,
    suggestedServiceNames,
    type NewOfferingInput,
    type OfferingCategory,
    type OfferingRecord,
    type OfferingServiceDay
  } from '$lib/offerings';
  import { parseAmount } from '$lib/welfare';

  let {
    backHref,
    initialRecord,
    onsave,
    submitLabel = 'Save offering',
    title = 'Record offering',
    intro = 'Enter the contribution total for one service and offering category.'
  }: {
    backHref: string;
    initialRecord?: OfferingRecord;
    onsave: (input: NewOfferingInput) => Promise<void> | void;
    submitLabel?: string;
    title?: string;
    intro?: string;
  } = $props();

  const seedRecord = untrack(() => initialRecord);

  let date = $state(seedRecord?.date ?? todayIso());
  let serviceDay = $state<OfferingServiceDay>(seedRecord?.serviceDay ?? 'sunday');
  let serviceName = $state(seedRecord?.serviceName ?? 'First service English');
  let category = $state<OfferingCategory>(seedRecord?.category ?? 'service-offering');
  let amountInput = $state(seedRecord ? (seedRecord.amount / 100).toFixed(2) : '');
  let note = $state(seedRecord?.note ?? '');
  let error = $state('');

  const suggestions = $derived(suggestedServiceNames[serviceDay]);

  function handleServiceDayChange(nextDay: string): void {
    const typedDay = nextDay as OfferingServiceDay;

    serviceDay = typedDay;
    const defaults = suggestedServiceNames[typedDay];

    if (defaults.length && !initialRecord) {
      serviceName = defaults[0];
    }
  }

  async function handleSubmit(event: SubmitEvent): Promise<void> {
    event.preventDefault();
    error = '';

    const parsedAmount = parseAmount(amountInput);

    if (parsedAmount <= 0) {
      error = 'Enter a positive offering amount in GHS, for example 450 or 450.50.';

      return;
    }

    try {
      await onsave({
        amount: parsedAmount,
        category,
        date,
        note,
        serviceDay,
        serviceName
      });
    } catch (caught) {
      error = caught instanceof Error ? caught.message : 'Unable to save offering.';
    }
  }
</script>

<section class="page offering-form-page">
  <Breadcrumbs items={[{ href: backHref, label: 'Offering' }]} />

  <header class="page-head">
    <div>
      <p class="eyebrow">Finance</p>
      <h1 tabindex="-1">{title}</h1>
      <p class="page-intro">{intro}</p>
    </div>
  </header>

  <form class="panel offering-form" novalidate onsubmit={handleSubmit}>
    <div class="offering-form-grid">
      <div class="field">
        <label for="offering-date">Service date</label>
        <EgliseDatePicker id="offering-date" bind:value={date} autocomplete="off" />
      </div>

      <div class="field">
        <label for="offering-service-day">Service schedule</label>
        <EgliseSelect
          id="offering-service-day"
          menuMode="floating"
          value={serviceDay}
          onchange={handleServiceDayChange}
          options={offeringServiceDays}
        />
      </div>

      <div class="field">
        <label for="offering-type">Offering category</label>
        <EgliseSelect
          id="offering-type"
          menuMode="floating"
          bind:value={category}
          options={offeringCategories}
        />
      </div>

      <div class="field">
        <label for="offering-amount">Amount (GHS)</label>
        <input
          class="money-value"
          id="offering-amount"
          inputmode="decimal"
          type="text"
          bind:value={amountInput}
          placeholder="0.00"
        />
      </div>
    </div>

    <div class="field">
      <label for="offering-service-name">Service name</label>
      <input
        id="offering-service-name"
        type="text"
        bind:value={serviceName}
        maxlength={80}
        placeholder="e.g. First service English"
      />
      {#if suggestions.length}
        <div class="service-suggestions" aria-label="Common service names">
          {#each suggestions as suggestion}
            <button
              class="suggestion-chip"
              class:selected={serviceName.trim().toLocaleLowerCase() ===
                suggestion.toLocaleLowerCase()}
              onclick={() => (serviceName = suggestion)}
              type="button"
            >
              {suggestion}
            </button>
          {/each}
        </div>
      {/if}
    </div>

    <div class="field">
      <label for="offering-note">Note (optional)</label>
      <textarea
        id="offering-note"
        rows={6}
        bind:value={note}
        placeholder="Hall, venue, or count note"
      ></textarea>
    </div>

    {#if error}
      <p class="form-error" role="alert">{error}</p>
    {/if}

    <div class="offering-form-actions">
      <a class="button secondary" href={backHref}>
        <IconX aria-hidden="true" size={16} stroke={1.8} />
        Cancel
      </a>
      <button class="button primary" type="submit">
        <IconCheck aria-hidden="true" size={16} stroke={1.8} />
        {submitLabel}
      </button>
    </div>
  </form>
</section>

<style>
  .offering-form-page {
    display: grid;
    gap: 16px;
    align-content: start;
    width: 100%;
    max-width: 1040px;
    margin: 0 auto;
  }

  .offering-form {
    display: grid;
    gap: 16px;
  }

  .offering-form-grid {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 14px 16px;
  }

  #offering-note {
    min-height: 192px;
  }

  .service-suggestions {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    margin-top: 6px;
  }

  .suggestion-chip {
    min-height: 36px;
    padding: 4px 12px;
    border: 1px solid var(--border);
    border-radius: 999px;
    color: var(--text-primary);
    background: var(--canvas);
    font-size: 13px;
    font-weight: 500;
  }

  .suggestion-chip:hover {
    border-color: var(--primary);
    color: var(--primary);
  }

  .suggestion-chip.selected {
    border-color: var(--primary);
    color: var(--primary);
    background: #e7ede3;
  }

  .form-error {
    margin: 0;
    padding: 10px 12px;
    border: 1px solid var(--danger);
    border-radius: 8px;
    color: #7a2f25;
    background: #fbefec;
    font-size: 14px;
  }

  .offering-form-actions {
    display: flex;
    flex-wrap: wrap;
    justify-content: flex-end;
    gap: 10px;
    margin-top: 4px;
  }

  @media (max-width: 960px) {
    .offering-form-grid {
      grid-template-columns: minmax(0, 1fr);
    }

    .offering-form-actions {
      display: grid;
      grid-template-columns: minmax(0, 1fr);
    }
  }
</style>
