<script lang="ts">
  import { page } from '$app/state';
  import FeedbackWorkspace from '$lib/components/FeedbackWorkspace.svelte';
  import PageSkeleton from '$lib/components/PageSkeleton.svelte';
  import { useFeedbackWorkspaceContext } from '$lib/feedback-context';
  import { activeV2Role, canViewAllV2Feedback } from '$lib/v2-roles';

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
  <PageSkeleton
    routeId="/home-v2/feedback"
    search={page.url.search}
    role={$activeV2Role}
    showRoleColumn={canViewAllV2Feedback($activeV2Role)}
  />
{/if}
