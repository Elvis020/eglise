<script lang="ts">
  import { page } from '$app/state';
  import V2ComingSoonPage from '$lib/components/v2/V2ComingSoonPage.svelte';
  import { v2ComingSoonContent } from '$lib/v2-navigation';

  const content = $derived(v2ComingSoonContent(page.url.pathname));
</script>

<V2ComingSoonPage
  description={content.description}
  eyebrow={content.eyebrow}
  highlights={content.highlights}
  icon={content.icon}
  title={content.title}
/>
