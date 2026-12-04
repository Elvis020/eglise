import { describe, expect, it } from 'vitest';
import {
  createInviteToken,
  hashInviteToken,
  normaliseEmail,
  normaliseFullName
} from '$lib/server/invite-crypto';
import { isValidInviteRole } from '$lib/server/manual-invites';

describe('workspace invitations', () => {
  it('creates opaque URL-safe tokens with stable hashes', async () => {
    const token = createInviteToken();

    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(await hashInviteToken(token)).toHaveLength(64);
    expect(await hashInviteToken(token)).toBe(await hashInviteToken(token));
  });

  it('validates only assignable workspace invitation roles', () => {
    expect(isValidInviteRole('admin')).toBe(true);
    expect(isValidInviteRole('facilitator')).toBe(true);
    expect(isValidInviteRole('school_facilitator')).toBe(true);
    expect(isValidInviteRole('people_administrator')).toBe(false);
    expect(isValidInviteRole('people_editor')).toBe(false);
    expect(isValidInviteRole('people_viewer')).toBe(false);
    expect(isValidInviteRole('owner')).toBe(false);
    expect(isValidInviteRole('')).toBe(false);
  });

  it('normalises an invited email before looking it up', () => {
    expect(normaliseEmail('  Owner@Church.org ')).toBe('owner@church.org');
  });

  it('normalises name whitespace before profile storage', () => {
    expect(normaliseFullName('  Ama   Owusu  ')).toBe('Ama Owusu');
  });
});
