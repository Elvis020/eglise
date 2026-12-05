import { getContext, setContext } from 'svelte';

type WorkspaceExitGuard = (continueExit: () => Promise<void>) => boolean;

type AppShellContext = {
  isLoggingOut: () => boolean;
  registerWorkspaceExitGuard: (guard: WorkspaceExitGuard) => () => void;
  requestLogout: () => void;
};

const appShellContextKey = Symbol('eglise-app-shell');

export function provideAppShellContext(context: AppShellContext): void {
  setContext(appShellContextKey, context);
}

export function useAppShellContext(): AppShellContext {
  const context = getContext<AppShellContext>(appShellContextKey);

  if (!context) {
    throw new Error('The app shell context is unavailable.');
  }

  return context;
}
