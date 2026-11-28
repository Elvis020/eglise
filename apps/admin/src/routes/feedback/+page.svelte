<script lang="ts">
  import FeedbackWorkspace from '$lib/components/FeedbackWorkspace.svelte';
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
  <section class="page"><p class="status" role="status">Loading feedback…</p></section>
{/if}
