import { describe, expect, it, vi } from 'vitest';
import { GET, POST } from '../src/routes/api/role-resources/+server';
import { GET as download } from '../src/routes/api/role-resources/file/+server';
import { resourceId, resourceName } from '../src/lib/server/role-resources';

const workspaceId = '11111111-1111-4111-8111-111111111111';

function setup(role: string) {
  const list = vi.fn().mockResolvedValue({ data: [], error: null });
  const upload = vi.fn().mockResolvedValue({ error: null });
  const getFile = vi.fn().mockResolvedValue({ data: new Blob(['test']), error: null });
  const from = vi.fn().mockReturnValue({ list, upload, download: getFile });
  const locals = {
    user: { id: 'user' },
    workspace: { id: workspaceId, role },
    supabase: { storage: { from } }
  } as unknown as App.Locals;

  return { locals, list, upload, getFile };
}

function listEvent(locals: App.Locals, audience: string) {
  return {
    locals,
    url: new URL(`https://example.test/api/role-resources?audience=${audience}`)
  } as Parameters<typeof GET>[0];
}

function fileEvent(locals: App.Locals, audience: string, id: string) {
  return {
    locals,
    url: new URL(
      `https://example.test/api/role-resources/file?audience=${audience}&id=${encodeURIComponent(id)}`
    )
  } as Parameters<typeof download>[0];
}

function uploadEvent(
  locals: App.Locals,
  audience = 'facilitator',
  file = new File(['test'], 'Guide é.pdf')
) {
  const form = new FormData();

  form.set('audience', audience);
  form.set('file', file);

  return {
    locals,
    request: new Request('https://example.test/api/role-resources', { method: 'POST', body: form })
  } as Parameters<typeof POST>[0];
}

describe('workspace role resources', () => {
  it('allows assigned admin to upload once and retains the original filename', async () => {
    const { locals, upload } = setup('admin');
    const response = await POST(uploadEvent(locals));
    const { item } = await response.json();

    expect(response.status).toBe(201);
    expect(response.headers.get('cache-control')).toBe('private, no-store');
    expect(item.name).toBe('Guide é.pdf');
    expect(resourceName(item.id)).toBe(item.name);
    expect(upload).toHaveBeenCalledOnce();
    expect(upload.mock.calls[0][0]).toBe(`${workspaceId}/facilitator/${item.id}`);
  });

  it('allows assigned owners to upload to both audiences', async () => {
    for (const audience of ['facilitator', 'school_facilitator']) {
      const { locals, upload } = setup('owner');
      const response = await POST(uploadEvent(locals, audience));
      const { item } = await response.json();

      expect(response.status).toBe(201);
      expect(upload.mock.calls[0][0]).toBe(`${workspaceId}/${audience}/${item.id}`);
    }
  });

  it('denies facilitators upload even when viewing admin', async () => {
    for (const role of ['facilitator', 'school_facilitator']) {
      const { locals, upload } = setup(role);

      expect((await POST(uploadEvent(locals))).status).toBe(403);
      expect(upload).not.toHaveBeenCalled();
    }
  });

  it('limits facilitators to their audience and allows owner and admin to read both', async () => {
    for (const role of ['owner', 'admin', 'facilitator', 'school_facilitator']) {
      for (const audience of ['facilitator', 'school_facilitator']) {
        const { locals, list } = setup(role);
        const response = await GET(listEvent(locals, audience));
        const allowed = role === 'owner' || role === 'admin' || role === audience;

        expect(response.status).toBe(allowed ? 200 : 403);
        if (allowed) expect(list.mock.calls[0][0]).toBe(`${workspaceId}/${audience}`);
        else expect(list).not.toHaveBeenCalled();
      }
    }
  });

  it('rejects foreign or malformed paths and returns attachment downloads', async () => {
    const { locals, getFile } = setup('facilitator');
    const id = resourceId('Guide é.pdf');

    expect((await download(fileEvent(locals, 'facilitator', `other/${id}`))).status).toBe(400);
    expect((await download(fileEvent(locals, 'school_facilitator', id))).status).toBe(403);
    expect(getFile).not.toHaveBeenCalled();

    const response = await download(fileEvent(locals, 'facilitator', id));

    expect(response.status).toBe(200);
    expect(response.headers.get('content-disposition')).toContain('attachment;');
    expect(response.headers.get('cache-control')).toBe('private, no-store');
    expect(getFile.mock.calls[0][0]).toBe(`${workspaceId}/facilitator/${id}`);
  });

  it('caps the streamed request body even with missing or misleading content length', async () => {
    for (const length of [null, '1']) {
      const { locals, upload } = setup('admin');
      const request = new Request('https://example.test/api/role-resources', {
        method: 'POST',
        headers: {
          'content-type': 'multipart/form-data; boundary=example',
          ...(length ? { 'content-length': length } : {})
        },
        body: new Uint8Array(5 * 1024 * 1024 + 64 * 1024 + 1)
      });

      const response = await POST({ locals, request } as Parameters<typeof POST>[0]);

      expect(response.status).toBe(413);
      expect(upload).not.toHaveBeenCalled();
    }
  });

  it('accepts a 5 MiB resource including its multipart envelope', async () => {
    const { locals, upload } = setup('admin');
    const file = new File([new Uint8Array(5 * 1024 * 1024)], 'guide.pdf');

    expect((await POST(uploadEvent(locals, 'facilitator', file))).status).toBe(201);
    expect(upload).toHaveBeenCalledOnce();
  });

  it('rejects a resource one byte over 5 MiB without writing', async () => {
    const { locals, upload } = setup('admin');
    const file = new File([new Uint8Array(5 * 1024 * 1024 + 1)], 'large.pdf');
    const response = await POST(uploadEvent(locals, 'facilitator', file));

    expect(response.status).toBe(413);
    expect((await response.json()).error).toContain('5 MiB');
    expect(upload).not.toHaveBeenCalled();
  });
});
