<script lang="ts">
  import { personKindLabels, type PersonDetailsErrors, type PersonKind } from '$lib/domain';
  import EgliseSelect, { type EgliseSelectOption } from './EgliseSelect.svelte';

  let {
    name = $bindable(''),
    kind = $bindable<PersonKind>('person'),
    phone = $bindable(''),
    neighbourhood = $bindable(''),
    errors = {},
    idPrefix = '',
    kindDisabled = false,
    kindHelp = 'This does not assign membership or a neighbourhood.',
    onchange = () => undefined
  }: {
    name?: string;
    kind?: PersonKind;
    phone?: string;
    neighbourhood?: string;
    errors?: PersonDetailsErrors;
    idPrefix?: string;
    kindDisabled?: boolean;
    kindHelp?: string;
    onchange?: () => void;
  } = $props();

  const personKindOptions: EgliseSelectOption[] = Object.entries(personKindLabels).map(
    ([value, label]) => ({ value, label })
  );

  const kindId = $derived(`${idPrefix}person-kind`);
  const kindHelpId = $derived(`${idPrefix}person-kind-help`);
  const nameId = $derived(`${idPrefix}name`);
  const nameErrorId = $derived(`${idPrefix}name-error`);
  const phoneId = $derived(`${idPrefix}phone`);
  const phoneHelpId = $derived(`${idPrefix}phone-help`);
  const phoneErrorId = $derived(`${idPrefix}phone-error`);
  const neighbourhoodId = $derived(`${idPrefix}neighbourhood`);
  const neighbourhoodErrorId = $derived(`${idPrefix}neighbourhood-error`);
</script>

<div class="field">
  <label for={kindId}>Person type</label>
  <EgliseSelect
    ariaDescribedby={kindHelpId}
    id={kindId}
    bind:value={kind}
    options={personKindOptions}
    disabled={kindDisabled}
    {onchange}
  />
  <p class="help" id={kindHelpId}>{kindHelp}</p>
</div>

<div class="field">
  <label for={nameId}>Full name</label>
  <input
    id={nameId}
    bind:value={name}
    autocomplete="name"
    aria-invalid={Boolean(errors.name)}
    aria-describedby={errors.name ? nameErrorId : undefined}
  />
  <p class="error" id={nameErrorId} role="alert">{errors.name ?? ''}</p>
</div>

<div class="field">
  <label for={phoneId}>Phone number (required)</label>
  <input
    id={phoneId}
    bind:value={phone}
    type="tel"
    required
    inputmode="tel"
    autocomplete="tel"
    aria-invalid={Boolean(errors.phone)}
    aria-describedby={errors.phone ? `${phoneHelpId} ${phoneErrorId}` : phoneHelpId}
  />
  <p class="help" id={phoneHelpId}>
    Use a Ghanaian mobile number or international E.164 number. A shared number is valid.
  </p>
  <p class="error" id={phoneErrorId} role="alert">{errors.phone ?? ''}</p>
</div>

<div class="field">
  <label for={neighbourhoodId}>Neighbourhood <span class="field-optional">Optional</span></label>
  <input
    id={neighbourhoodId}
    bind:value={neighbourhood}
    aria-invalid={Boolean(errors.neighbourhood)}
    aria-describedby={errors.neighbourhood ? neighbourhoodErrorId : undefined}
  />
  <p class="error" id={neighbourhoodErrorId} role="alert">{errors.neighbourhood ?? ''}</p>
</div>
