import { describe, expect, it } from 'vitest';

import { safeNextPath } from '../src/lib/server/navigation';

describe('safeNextPath', () => {
  it('uses the role-aware root when no next path is supplied', () => {
    expect(safeNextPath(null)).toBe('/');
  });

  it('avoids returning authenticated users to an authentication page', () => {
    expect(safeNextPath('/login?next=%2Fhome-v2')).toBe('/');
    expect(safeNextPath('/signup#start')).toBe('/');
  });

  it('preserves an internal path, query, and fragment', () => {
    expect(safeNextPath('/people?filter=member#directory')).toBe('/people?filter=member#directory');
  });

  it('rejects external, protocol-relative, and backslash redirect targets', () => {
    expect(safeNextPath('https://attacker.example')).toBe('/home-v2');
    expect(safeNextPath('//attacker.example')).toBe('/home-v2');
    expect(safeNextPath('/\\attacker.example')).toBe('/home-v2');
    expect(safeNextPath('/people\u0000')).toBe('/home-v2');
    expect(safeNextPath('http://[')).toBe('/home-v2');
    expect(safeNextPath('/a/..//attacker.example')).toBe('/home-v2');
    expect(safeNextPath('/.//attacker.example')).toBe('/home-v2');
    expect(safeNextPath('/%2e//attacker.example')).toBe('/home-v2');
  });
});
