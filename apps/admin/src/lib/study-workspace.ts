import { getContext, setContext } from 'svelte';
import { get, readonly, writable, type Readable } from 'svelte/store';

import { todayIso } from '$lib/calendar-period';
import { people } from '$lib/people';
import {
  applyStudyCommand,
  createStudyClassRegister,
  type StudyClassRegister,
  type StudyCommand
} from '$lib/study-classes';

type StudyWorkspaceScope = {
  canManage: () => boolean;
  isPilot: () => boolean;
};

export type StudyWorkspace = {
  register: Readable<StudyClassRegister>;
  loading: Readable<boolean>;
  ready: Readable<boolean>;
  error: Readable<string>;
  readonly canManage: boolean;
  readonly isPilot: boolean;
  execute: (command: StudyCommand) => Promise<void>;
  reload: () => Promise<void>;
};

type StudyWorkspaceController = StudyWorkspace & {
  reset: () => void;
};

type StudyApiResponse = {
  register: StudyClassRegister;
  version: number;
};

const studyWorkspaceContextKey = Symbol('eglise-study-workspace');

function activeDirectoryPersonIds(): Set<string> {
  return new Set(
    get(people)
      .filter((person) => person.recordState === 'active')
      .map((person) => person.id)
  );
}

function defaultRegister(): StudyClassRegister {
  return createStudyClassRegister();
}

async function responseError(response: Response): Promise<Error> {
  const fallback = 'The Bible Study register could not be updated. Please try again.';

  try {
    const body = (await response.json()) as { error?: string };

    return new Error(body.error || fallback);
  } catch {
    return new Error(fallback);
  }
}

export function createStudyWorkspace(scope: StudyWorkspaceScope): StudyWorkspaceController {
  const register = writable<StudyClassRegister>(defaultRegister());
  const loading = writable(false);
  const ready = writable(scope.isPilot());
  const error = writable('');
  let version: number | undefined;
  let requestId = 0;

  function belongsToCurrentScope(currentRequestId: number): boolean {
    return currentRequestId === requestId;
  }

  function reset(): void {
    requestId += 1;
    version = undefined;
    register.set(defaultRegister());
    loading.set(false);
    ready.set(scope.isPilot());
    error.set('');
  }

  async function reload(): Promise<void> {
    const currentRequestId = ++requestId;

    if (scope.isPilot()) {
      if (!belongsToCurrentScope(currentRequestId)) return;

      loading.set(false);
      error.set('');

      return;
    }

    if (!scope.canManage()) {
      if (!belongsToCurrentScope(currentRequestId)) return;

      loading.set(false);
      error.set('');

      return;
    }

    loading.set(true);
    error.set('');

    try {
      const response = await fetch('/api/bible-study');

      if (!response.ok) throw await responseError(response);

      const result = (await response.json()) as StudyApiResponse;

      if (!belongsToCurrentScope(currentRequestId)) return;

      register.set(result.register);
      version = result.version;
      ready.set(true);
    } catch (reason) {
      if (!belongsToCurrentScope(currentRequestId)) return;

      error.set(
        reason instanceof Error ? reason.message : 'The Bible Study register could not be loaded.'
      );
      throw reason;
    } finally {
      if (belongsToCurrentScope(currentRequestId)) loading.set(false);
    }
  }

  async function execute(command: StudyCommand): Promise<void> {
    if (!scope.canManage()) {
      const denied = new Error('You do not have permission to manage Bible Study classes.');

      error.set(denied.message);
      throw denied;
    }

    if (scope.isPilot()) {
      try {
        const nextRegister = applyStudyCommand(
          get(register),
          command,
          todayIso(),
          activeDirectoryPersonIds()
        );

        register.set(nextRegister);
        error.set('');
      } catch (reason) {
        error.set(
          reason instanceof Error
            ? reason.message
            : 'The Bible Study register could not be updated.'
        );
        throw reason;
      }

      return;
    }

    if (version === undefined) {
      const unavailable = new Error('Load the Bible Study register before making changes.');

      error.set(unavailable.message);
      throw unavailable;
    }

    const currentRequestId = ++requestId;

    loading.set(true);
    error.set('');

    try {
      const response = await fetch('/api/bible-study', {
        body: JSON.stringify({ command, version }),
        headers: { 'content-type': 'application/json' },
        method: 'POST'
      });

      if (response.status === 409) {
        if (belongsToCurrentScope(currentRequestId)) {
          version = undefined;
          error.set('This register changed elsewhere. Reload it before trying again.');
        }

        throw new Error('This register changed elsewhere. Reload it before trying again.');
      }

      if (!response.ok) throw await responseError(response);

      const result = (await response.json()) as StudyApiResponse;

      if (!belongsToCurrentScope(currentRequestId)) return;

      register.set(result.register);
      version = result.version;
    } catch (reason) {
      if (belongsToCurrentScope(currentRequestId) && !get(error)) {
        error.set(
          reason instanceof Error
            ? reason.message
            : 'The Bible Study register could not be updated.'
        );
      }
      throw reason;
    } finally {
      if (belongsToCurrentScope(currentRequestId)) loading.set(false);
    }
  }

  return {
    get canManage(): boolean {
      return scope.canManage();
    },
    get isPilot(): boolean {
      return scope.isPilot();
    },
    execute,
    error: readonly(error),
    loading: readonly(loading),
    ready: readonly(ready),
    register: readonly(register),
    reload,
    reset
  };
}

export function provideStudyWorkspace(context: StudyWorkspace): void {
  setContext(studyWorkspaceContextKey, context);
}

export function useStudyWorkspace(): StudyWorkspace {
  const context = getContext<StudyWorkspace>(studyWorkspaceContextKey);

  if (!context) {
    throw new Error('The Bible Study workspace is unavailable.');
  }

  return context;
}
