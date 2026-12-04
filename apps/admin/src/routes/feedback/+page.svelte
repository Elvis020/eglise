<script lang="ts">
  import { page } from '$app/state';
  import FeedbackWorkspace from '$lib/components/FeedbackWorkspace.svelte';
  import PageSkeleton from '$lib/components/PageSkeleton.svelte';
  import { useFeedbackWorkspaceContext } from '$lib/feedback-context';

  const feedbackWorkspace = useFeedbackWorkspaceContext();
  const context = $derived(feedbackWorkspace.feedbackContext());
  const ready = $derived(feedbackWorkspace.isReady());
</script>

{#if ready}
  {#key `${context.workspaceId}:${context.userId}`}
    <FeedbackWorkspace {context} onunreadchange={feedbackWorkspace.updateUnread} />
  {/key}
{:else}
  <PageSkeleton routeId="/feedback" search={page.url.search} />
{/if}
