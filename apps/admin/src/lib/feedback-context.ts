import { getContext, setContext } from 'svelte';

import type { FeedbackContext } from '$lib/feedback';

type FeedbackWorkspaceContext = {
  feedbackContext: () => FeedbackContext;
  isReady: () => boolean;
  updateUnread: (context: Pick<FeedbackContext, 'userId' | 'workspaceId'>, count?: number) => void;
};

const feedbackWorkspaceContextKey = Symbol('eglise-feedback-workspace');

export function provideFeedbackWorkspaceContext(context: FeedbackWorkspaceContext): void {
  setContext(feedbackWorkspaceContextKey, context);
}

export function useFeedbackWorkspaceContext(): FeedbackWorkspaceContext {
  const context = getContext<FeedbackWorkspaceContext>(feedbackWorkspaceContextKey);

  if (!context) throw new Error('The feedback workspace is unavailable.');

  return context;
}
