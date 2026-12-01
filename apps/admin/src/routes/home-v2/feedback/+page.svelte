<script lang="ts">
  import FeedbackWorkspace from '$lib/components/FeedbackWorkspace.svelte';
  import PageSkeleton from '$lib/components/PageSkeleton.svelte';
  import { useFeedbackWorkspaceContext } from '$lib/feedback-context';
  import { activeV2Role } from '$lib/v2-roles';

  const feedbackWorkspace = useFeedbackWorkspaceContext();
  const context = $derived(feedbackWorkspace.feedbackContext());
  const ready = $derived(feedbackWorkspace.isReady());
</script>

{#if ready}
  {#key `${context.workspaceId}:${context.userId}`}
    <FeedbackWorkspace
      basePath="/home-v2/feedback"
      {context}
      onunreadchange={feedbackWorkspace.updateUnread}
      v2Role={$activeV2Role}
    />
  {/key}
{:else}
  <PageSkeleton routeId="/feedback" />
{/if}
