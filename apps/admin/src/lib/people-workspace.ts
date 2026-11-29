import { getContext, setContext } from 'svelte';
import { get, readonly, writable, type Readable } from 'svelte/store';

import type { Person } from '$lib/domain';
import type { PeopleCommand } from '$lib/people-commands';
import { people as pilotPeople } from '$lib/people';

type PeopleWorkspaceScope = {
  isPrototype: () => boolean;
  canCreate?: () => boolean;
  onLoaded?: (people: Person[]) => void;
};

type PeopleResponse = {
  people: Person[];
  version: number;
  createdIds: string[];
};

export type PeopleCommandResult = {
  createdIds: string[];
};

export type PeopleWorkspace = {
  people: Readable<Person[]>;
  ready: Readable<boolean>;
  loading: Readable<boolean>;
  error: Readable<string>;
  readonly isPrototype: boolean;
  readonly canCreate: boolean;
  execute: (command: PeopleCommand) => Promise<PeopleCommandResult>;
  reload: () => Promise<void>;
};

export type PeopleWorkspaceController = PeopleWorkspace & {
  reset: () => void;
};

const peopleWorkspaceContextKey = Symbol('eglise-people-workspace');

function emptyPeople(): Person[] {
  return [];
}

async function responseError(response: Response): Promise<Error> {
  try {
    const body = (await response.json()) as { error?: string };

    return new Error(body.error || 'The people directory could not be updated.');
  } catch {
    return new Error('The people directory could not be updated.');
  }
}

export function createPeopleWorkspace(scope: PeopleWorkspaceScope): PeopleWorkspaceController {
  const people = writable<Person[]>(emptyPeople());
  const ready = writable(scope.isPrototype());
  const loading = writable(false);
  const error = writable('');
  let version: number | undefined;
  let requestId = 0;

  function isCurrent(currentRequestId: number): boolean {
    return currentRequestId === requestId;
  }

  function reset(): void {
    requestId += 1;
    version = undefined;
    people.set(emptyPeople());
    ready.set(scope.isPrototype());
    loading.set(false);
    error.set('');
  }

  async function reload(): Promise<void> {
    if (scope.isPrototype()) return;

    const currentRequestId = ++requestId;

    loading.set(true);
    error.set('');

    try {
      const response = await fetch('/api/people');

      if (!response.ok) throw await responseError(response);

      const result = (await response.json()) as Pick<PeopleResponse, 'people' | 'version'>;

      if (!isCurrent(currentRequestId)) return;

      people.set(result.people);
      version = result.version;
      ready.set(true);
      scope.onLoaded?.(result.people);
    } catch (reason) {
      if (!isCurrent(currentRequestId)) return;

      error.set(
        reason instanceof Error ? reason.message : 'The people directory could not be loaded.'
      );
      throw reason;
    } finally {
      if (isCurrent(currentRequestId)) loading.set(false);
    }
  }

  async function execute(command: PeopleCommand): Promise<PeopleCommandResult> {
    if (scope.isPrototype()) {
      throw new Error('Prototype people commands must use the pilot directory workflow.');
    }

    if (version === undefined) {
      const unavailable = new Error('Load the people directory before making changes.');

      error.set(unavailable.message);
      throw unavailable;
    }

    const currentRequestId = ++requestId;

    loading.set(true);
    error.set('');

    try {
      const response = await fetch('/api/people', {
        body: JSON.stringify({ command, version }),
        headers: { 'content-type': 'application/json' },
        method: 'POST'
      });

      if (response.status === 409) {
        const conflict = new Error(
          'The directory changed elsewhere. Reload it before trying again.'
        );

        if (isCurrent(currentRequestId)) {
          version = undefined;
          error.set(conflict.message);
        }
        throw conflict;
      }

      if (!response.ok) throw await responseError(response);

      const result = (await response.json()) as PeopleResponse;

      if (!isCurrent(currentRequestId)) return { createdIds: [] };

      people.set(result.people);
      version = result.version;

      return { createdIds: result.createdIds };
    } catch (reason) {
      if (isCurrent(currentRequestId) && !get(error)) {
        error.set(
          reason instanceof Error ? reason.message : 'The people directory could not be updated.'
        );
      }
      throw reason;
    } finally {
      if (isCurrent(currentRequestId)) loading.set(false);
    }
  }

  return {
    error: readonly(error),
    execute,
    loading: readonly(loading),
    get isPrototype(): boolean {
      return scope.isPrototype();
    },
    get canCreate(): boolean {
      return scope.canCreate?.() ?? scope.isPrototype();
    },
    people: scope.isPrototype() ? pilotPeople : readonly(people),
    ready: readonly(ready),
    reload,
    reset
  };
}

export function providePeopleWorkspace(context: PeopleWorkspace): void {
  setContext(peopleWorkspaceContextKey, context);
}

export function usePeopleWorkspace(): PeopleWorkspace {
  const context = getContext<PeopleWorkspace>(peopleWorkspaceContextKey);

  if (!context) throw new Error('The people workspace is unavailable.');

  return context;
}
