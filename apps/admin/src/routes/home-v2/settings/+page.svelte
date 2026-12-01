<script lang="ts">
  import SettingsPage from '../../settings/+page.svelte';
  import type { ActionData, PageData } from '../../settings/$types';

  let { data, form }: { data: PageData; form: ActionData } = $props();
</script>

<SettingsPage {data} {form} />
