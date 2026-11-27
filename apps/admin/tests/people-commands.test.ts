import { describe, expect, it } from 'vitest';

import { createPerson, type Person } from '../src/lib/domain';
import { applyPeopleCommand } from '../src/lib/server/people-commands';

const today = '2026-11-27';

function person(kind: Person['kind'] = 'visitor'): Person {
  return {
    ...createPerson('Ama Mensah', '0241234567', '', kind),
    id: 'ama',
    journey: [{ stage: kind, recordedOn: '2026-11-20', note: '' }],
    recordHistory: [{ action: 'created', recordedOn: '2026-11-20', note: 'Created.' }]
  };
}

describe('people commands', () => {
  it('accepts an optional neighbourhood when creating a person', () => {
    const result = applyPeopleCommand(
      [],
      {
        type: 'create',
        person: { name: 'Ama Mensah', kind: 'person', phone: '0241234567', neighbourhood: '' }
      },
      today
    );

    expect(result.changed[0].neighbourhood).toBe('');
  });

  it('accepts an empty optional note for the next journey stage', () => {
    const result = applyPeopleCommand(
      [person()],
      {
        type: 'record-journey-stage',
        id: 'ama',
        entry: { stage: 'first-timer', recordedOn: today, note: '' }
      },
      today
    );

    expect(result.changed[0].journey.at(-1)).toMatchObject({ note: '', stage: 'first-timer' });
  });

  it('rejects non-string optional fields without throwing a TypeError', () => {
    expect(() =>
      applyPeopleCommand(
        [person()],
        {
          type: 'record-journey-stage',
          id: 'ama',
          entry: { stage: 'first-timer', recordedOn: today, note: 4 }
        } as never,
        today
      )
    ).toThrow('next valid journey stage');
  });

  it('clears all recognition-only fields when a membership is corrected', () => {
    const recognised = applyPeopleCommand(
      [person('person')],
      {
        type: 'set-membership',
        id: 'ama',
        recognised: true,
        assimilationCompletedOn: '2026-11-01',
        recognisedOn: '2026-11-02',
        evidence: 'Membership register'
      },
      today
    ).changed[0];

    const corrected = applyPeopleCommand(
      [recognised],
      { type: 'set-membership', id: 'ama', recognised: false, correctionNote: 'Record corrected.' },
      today
    ).changed[0];

    expect(corrected.membership).toMatchObject({
      recognised: false,
      assimilationCompletedOn: '',
      recognisedOn: '',
      evidence: '',
      correctionNote: 'Record corrected.'
    });
  });
});
