import { describe, expect, it, vi } from 'vitest';
import { load } from '../src/routes/(workspace)/settings/+page.server';

vi.mock('$lib/server/supabase', () => ({ isSupabaseAuthConfigured: () => true }));

function settingsRequest(role: string, rpc: ReturnType<typeof vi.fn>, query = '') {
  return {
    locals: { user: { id: 'current-user' }, supabase: { rpc } },
    parent: async () => ({ workspace: { id: 'test-workspace', role } }),
    url: new URL(`https://example.test/settings${query}`)
  } as unknown as Parameters<typeof load>[0];
}

describe('workspace access in Settings', () => {
  it('returns Admin for existing administrators and pending administrator invitations', async () => {
    const rpc = vi.fn().mockResolvedValue({
      data: {
        total: 3,
        rows: [
          { id: 'member', status: 'active', role: 'people_administrator' },
          { id: 'invite', status: 'pending', role: 'people_administrator' },
          { id: 'viewer', status: 'active', role: 'people_viewer' }
        ]
      },
      error: null
    });

    const result = await load(settingsRequest('owner', rpc));

    expect(result).toMatchObject({
      accessTotalCount: 3,
      accessRows: [
        { status: 'active', userId: 'member', role: 'admin' },
        { status: 'pending', id: 'invite', role: 'admin' },
        { status: 'active', userId: 'viewer', role: 'people_viewer' }
      ]
    });
  });

  it('opens a bookmarked administrator filter as Admin', async () => {
    const rpc = vi.fn().mockResolvedValue({ data: { total: 0, rows: [] }, error: null });
    const result = await load(settingsRequest('owner', rpc, '?accessRole=people_administrator'));

    expect(result).toMatchObject({ accessFilters: { role: 'admin' } });
    expect(rpc).toHaveBeenCalledWith(
      'get_workspace_access',
      expect.objectContaining({ role_filter: 'admin' })
    );
  });

  it.each(['people_administrator', 'admin'])(
    'allows %s to invite without loading the access list',
    async (role) => {
      const rpc = vi.fn();

      await expect(load(settingsRequest(role, rpc))).resolves.toMatchObject({
        accessManagement: 'admin',
        accessRows: []
      });
      expect(rpc).not.toHaveBeenCalled();
    }
  );
});

it('rejects Settings access for facilitators', async () => {
  const rpc = vi.fn();

  await expect(load(settingsRequest('facilitator', rpc))).rejects.toMatchObject({ status: 303 });
  expect(rpc).not.toHaveBeenCalled();
});
