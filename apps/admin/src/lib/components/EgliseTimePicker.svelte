<script lang="ts">
  import { tick } from 'svelte';
  import IconClock from '@tabler/icons-svelte-runes/icons/clock';

  let {
    id,
    value = $bindable(),
    disabled = false,
    ariaInvalid = false,
    ariaDescribedby,
    label = 'Choose time',
    onchange
  }: {
    id: string;
    value: string;
    disabled?: boolean;
    ariaInvalid?: boolean;
    ariaDescribedby?: string;
    label?: string;
    onchange?: (value: string) => void;
  } = $props();

  const hours = Array.from({ length: 24 }, (_, hour) => hour);
  const minutes = Array.from({ length: 60 }, (_, minute) => minute);

  let root: HTMLDivElement;
  let input: HTMLInputElement;
  let toggle: HTMLButtonElement;
  let popup = $state<HTMLDivElement>();
  let isOpen = $state(false);
  let openUpward = $state(false);
  let alignRight = $state(false);
  let inputValue = $state(formatTime(parseTime(value)));
  let inputHasUncommittedValue = $state(false);
  let inputError = $state('');
  let selectedTime = $derived(parseTime(value) ?? { hour: 0, minute: 0 });
  let inputDescribedby = $derived(
    [ariaDescribedby, inputError ? `${id}-time-error` : undefined].filter(Boolean).join(' ')
  );

  $effect(() => {
    if (document.activeElement !== input && !inputHasUncommittedValue) {
      inputValue = formatTime(parseTime(value));
    }
  });

  function formatNumber(value: number): string {
    return String(value).padStart(2, '0');
  }

  function formatTime(time: { hour: number; minute: number } | undefined): string {
    return time ? `${formatNumber(time.hour)}:${formatNumber(time.minute)}` : '';
  }

  function parseTime(time: string): { hour: number; minute: number } | undefined {
    const match = /^(\d{1,2}):(\d{2})$/.exec(time.trim());

    if (!match) return undefined;

    const hour = Number(match[1]);
    const minute = Number(match[2]);

    return hour >= 0 && hour <= 23 && minute >= 0 && minute <= 59 ? { hour, minute } : undefined;
  }

  function commitInput(): void {
    const parsedTime = parseTime(inputValue);

    if (!inputValue.trim()) {
      value = '';
      inputHasUncommittedValue = false;
      inputError = '';
      onchange?.(value);

      return;
    }

    if (!parsedTime) {
      value = '';
      inputHasUncommittedValue = true;
      inputError = 'Enter a time from 00:00 to 23:59.';
      onchange?.(value);

      return;
    }

    value = formatTime(parsedTime);
    inputValue = value;
    inputHasUncommittedValue = false;
    inputError = '';
    onchange?.(value);
  }

  function updatePopupPlacement(): void {
    if (!root) return;

    const bounds = root.getBoundingClientRect();
    const navigationBounds = document
      .querySelector('.mobile-bottom-navigation')
      ?.getBoundingClientRect();
    const topbarBounds = document.querySelector('.mobile-topbar')?.getBoundingClientRect();
    const visibleTop = topbarBounds?.height ? topbarBounds.bottom : 8;
    const visibleBottom = navigationBounds?.height ? navigationBounds.top : window.innerHeight;
    const popupHeight = popup?.offsetHeight || 290;
    const popupWidth = popup?.offsetWidth || 360;
    const spaceBelow = visibleBottom - bounds.bottom - 8;
    const spaceAbove = bounds.top - visibleTop - 8;

    openUpward = spaceBelow < popupHeight && spaceAbove > spaceBelow;
    alignRight = bounds.left + popupWidth > window.innerWidth - 8 && bounds.right >= popupWidth;
  }

  function open(): void {
    if (disabled) return;

    isOpen = true;
    if (window.matchMedia('(max-width: 960px)').matches) {
      root.scrollIntoView({
        block: 'nearest',
        behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'
      });
    }
    void tick().then(() => {
      updatePopupPlacement();
      root.querySelector<HTMLButtonElement>('[data-time-selected="true"]')?.focus();
    });
  }

  function close(returnFocus = false): void {
    isOpen = false;

    if (returnFocus) void tick().then(() => toggle.focus());
  }

  function chooseTime(hour: number, minute: number, closeAfterChoice: boolean): void {
    value = formatTime({ hour, minute });
    inputValue = value;
    inputHasUncommittedValue = false;
    inputError = '';
    onchange?.(value);

    if (closeAfterChoice) close(true);
  }

  function chooseHour(hour: number): void {
    chooseTime(hour, selectedTime.minute, false);
  }

  function chooseMinute(minute: number): void {
    chooseTime(selectedTime.hour, minute, true);
  }

  function handleWindowPointerdown(event: PointerEvent): void {
    if (isOpen && event.target instanceof Node && !root.contains(event.target)) close();
  }

  function handleOptionGridKeydown(event: KeyboardEvent): void {
    const currentButton = event.currentTarget as HTMLButtonElement;
    const container = currentButton.parentElement;

    if (!container) return;

    const buttons = [...container.querySelectorAll<HTMLButtonElement>('button')];
    const currentIndex = buttons.indexOf(currentButton);

    if (currentIndex === -1 || !buttons.length) return;

    const columns = window.matchMedia('(max-width: 400px)').matches ? 2 : 3;
    let nextIndex = -1;

    switch (event.key) {
      case 'ArrowLeft':
        nextIndex = Math.max(0, currentIndex - 1);
        break;
      case 'ArrowRight':
        nextIndex = Math.min(buttons.length - 1, currentIndex + 1);
        break;
      case 'ArrowUp':
        nextIndex = Math.max(0, currentIndex - columns);
        break;
      case 'ArrowDown':
        nextIndex = Math.min(buttons.length - 1, currentIndex + columns);
        break;
      case 'Home':
        nextIndex = 0;
        break;
      case 'End':
        nextIndex = buttons.length - 1;
        break;
    }

    if (nextIndex !== -1) {
      event.preventDefault();
      buttons[nextIndex]?.focus();
    }
  }

  function handlePickerKeydown(event: KeyboardEvent): void {
    if (event.key === 'Escape') {
      event.preventDefault();
      close(true);

      return;
    }

    if (event.key === 'Tab' && popup) {
      const hourSelected =
        popup.querySelector<HTMLButtonElement>(
          '[data-time-column="hour"] [data-time-selected="true"]'
        ) ?? popup.querySelector<HTMLButtonElement>('[data-time-column="hour"] button');
      const minuteSelected =
        popup.querySelector<HTMLButtonElement>(
          '[data-time-column="minute"] [data-time-selected="true"]'
        ) ?? popup.querySelector<HTMLButtonElement>('[data-time-column="minute"] button');

      if (!hourSelected || !minuteSelected) return;

      const inHours = Boolean(
        (document.activeElement as HTMLElement | null)?.closest('[data-time-column="hour"]')
      );

      event.preventDefault();
      (inHours ? minuteSelected : hourSelected).focus();
    }
  }
</script>

<svelte:window onpointerdown={handleWindowPointerdown} />

<div bind:this={root} class="eglise-time-picker">
  <div class="eglise-time-picker-input-wrap">
    <input
      bind:this={input}
      aria-describedby={inputDescribedby || undefined}
      aria-invalid={ariaInvalid || Boolean(inputError)}
      {disabled}
      {id}
      inputmode="numeric"
      maxlength="5"
      placeholder="HH:MM"
      value={inputValue}
      onblur={commitInput}
      oninput={(event) => {
        inputValue = event.currentTarget.value;
        inputHasUncommittedValue = true;
        inputError = '';
      }}
      onkeydown={(event) => {
        if (event.key === 'ArrowDown' && event.altKey) {
          event.preventDefault();
          open();
        }
      }}
    />
    <button
      bind:this={toggle}
      aria-controls={`${id}-picker`}
      aria-expanded={isOpen}
      aria-haspopup="dialog"
      aria-label="Open time picker"
      class="eglise-time-picker-toggle"
      {disabled}
      type="button"
      onclick={() => (isOpen ? close() : open())}
    >
      <IconClock aria-hidden="true" size={19} stroke={1.8} />
    </button>
  </div>

  {#if inputError}<p class="eglise-time-picker-error" id={`${id}-time-error`} role="alert">
      {inputError}
    </p>{/if}

  {#if isOpen}
    <div
      bind:this={popup}
      aria-label={label}
      class="eglise-time-picker-popup"
      class:align-right={alignRight}
      class:open-upward={openUpward}
      id={`${id}-picker`}
      role="dialog"
      tabindex="-1"
      onkeydown={handlePickerKeydown}
    >
      <p>Choose hour and minute</p>
      <div class="eglise-time-picker-columns">
        <section aria-label="Hours" class="eglise-time-picker-column" data-time-column="hour">
          <h3>Hour</h3>
          <div class="eglise-time-picker-options" role="group" aria-label="Hour choices">
            {#each hours as hour}
              <button
                aria-label={`${formatNumber(hour)} hours`}
                aria-pressed={selectedTime.hour === hour}
                data-time-selected={selectedTime.hour === hour}
                tabindex={selectedTime.hour === hour ? 0 : -1}
                type="button"
                onkeydown={handleOptionGridKeydown}
                onclick={() => chooseHour(hour)}>{formatNumber(hour)}</button
              >
            {/each}
          </div>
        </section>
        <section aria-label="Minutes" class="eglise-time-picker-column" data-time-column="minute">
          <h3>Minute</h3>
          <div class="eglise-time-picker-options" role="group" aria-label="Minute choices">
            {#each minutes as minute}
              <button
                aria-label={`${formatNumber(minute)} minutes`}
                aria-pressed={selectedTime.minute === minute}
                data-time-selected={selectedTime.minute === minute}
                tabindex={selectedTime.minute === minute ? 0 : -1}
                type="button"
                onkeydown={handleOptionGridKeydown}
                onclick={() => chooseMinute(minute)}>{formatNumber(minute)}</button
              >
            {/each}
          </div>
        </section>
      </div>
    </div>
  {/if}
</div>

<style>
  .eglise-time-picker {
    position: relative;
  }
  .eglise-time-picker-input-wrap {
    position: relative;
  }
  .eglise-time-picker input {
    padding-right: 48px;
  }
  .eglise-time-picker-toggle {
    position: absolute;
    top: 2px;
    right: 2px;
    display: grid;
    width: 40px;
    height: calc(100% - 4px);
    place-items: center;
    border: 0;
    border-radius: 6px;
    color: var(--primary);
    background: transparent;
  }
  .eglise-time-picker-toggle:hover:not(:disabled) {
    background: var(--surface);
  }
  .eglise-time-picker-error {
    margin: 8px 0 0;
    color: var(--danger);
    font-size: 14px;
  }
  .eglise-time-picker-popup {
    position: absolute;
    z-index: 40;
    top: calc(100% + 4px);
    left: 0;
    width: min(360px, calc(100vw - 32px));
    padding: 14px;
    border: 1px solid var(--border);
    border-radius: 12px;
    background: var(--surface-raised);
    box-shadow: 0 8px 20px #24271f26;
  }
  .eglise-time-picker-popup.open-upward {
    top: auto;
    bottom: calc(100% + 4px);
  }
  .eglise-time-picker-popup.align-right {
    right: 0;
    left: auto;
  }
  .eglise-time-picker-popup > p {
    margin: 0 0 10px;
    color: var(--text-secondary);
    font-size: 14px;
  }
  .eglise-time-picker-columns {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 12px;
  }
  .eglise-time-picker-column {
    min-width: 0;
  }
  .eglise-time-picker-column h3 {
    margin: 0 0 6px;
    color: var(--text-secondary);
    font: 600 14px var(--font-ui);
  }
  .eglise-time-picker-options {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    max-height: 196px;
    gap: 4px;
    overflow-y: auto;
    padding-right: 2px;
    scrollbar-color: var(--border) transparent;
    scrollbar-width: thin;
  }
  .eglise-time-picker-options::-webkit-scrollbar {
    width: 6px;
  }
  .eglise-time-picker-options::-webkit-scrollbar-thumb {
    border-radius: 999px;
    background: var(--border);
  }
  .eglise-time-picker-options button {
    min-height: 36px;
    border: 1px solid transparent;
    border-radius: 6px;
    color: var(--text-primary);
    background: transparent;
  }
  .eglise-time-picker-options button:hover,
  .eglise-time-picker-options button[aria-pressed='true'] {
    color: white;
    background: var(--primary);
  }

  @media (max-width: 960px) {
    .eglise-time-picker {
      scroll-margin-top: 96px;
    }

    .eglise-time-picker input {
      padding-right: 52px;
    }

    .eglise-time-picker-toggle {
      top: 0;
      right: 0;
      width: 44px;
      height: 100%;
    }

    .eglise-time-picker-popup {
      width: min(360px, calc(100vw - 24px));
    }

    .eglise-time-picker-options button {
      min-height: 44px;
    }
  }

  @media (max-width: 400px) {
    .eglise-time-picker-options {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }
</style>
