import { afterEach, describe, expect, it, vi } from 'vitest';

import { createPeopleWorkspace } from '../src/lib/people-workspace';

const command = {
  type: 'create' as const,
  person: {
    name: 'Ama Mensah',
    kind: 'person' as const,
    phone: '0241234567',
    neighbourhood: ''
  }
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('people workspace conflicts', () => {
  it('requires an explicit reload after a conflict and uses the refreshed version', async () => {
    let directoryVersion = 1;
    const fetchMock = vi.fn(async (_url: string, options?: RequestInit) => {
      if (!options) return Response.json({ people: [], version: directoryVersion });

      const body = JSON.parse(String(options.body)) as { version: number };

      if (body.version === 1) return Response.json({ error: 'Conflict' }, { status: 409 });

      expect(body.version).toBe(2);

      return Response.json({ people: [], version: 3, createdIds: ['person-1'] });
    });

    vi.stubGlobal('fetch', fetchMock);

    const workspace = createPeopleWorkspace({ isPrototype: () => false });

    await workspace.reload();
    await expect(workspace.execute(command)).rejects.toThrow('changed elsewhere');
    await expect(workspace.execute(command)).rejects.toThrow('Load the people directory');
    expect(fetchMock).toHaveBeenCalledTimes(2);

    directoryVersion = 2;
    await workspace.reload();
    await expect(workspace.execute(command)).resolves.toEqual({ createdIds: ['person-1'] });
    expect(fetchMock).toHaveBeenCalledTimes(4);
  });
});
