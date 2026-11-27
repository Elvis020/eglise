import {
  createPerson,
  nextJourneyStage,
  validatePersonDetails,
  type Person,
  type PersonKind
} from '$lib/domain';
import { validDate } from '$lib/calendar-period';
import type { PeopleCommand } from '$lib/people-commands';

export type PeopleCommandResult = {
  changed: Person[];
  createdIds: string[];
  capability: string;
};

const kinds: PersonKind[] = ['person', 'visitor', 'first-timer'];
const maxText = 500;

type Details = Pick<Person, 'name' | 'kind' | 'phone' | 'neighbourhood'>;

export function applyPeopleCommand(
  people: Person[],
  command: PeopleCommand,
  today: string
): PeopleCommandResult {
  const byId = new Map(people.map((person) => [person.id, person]));
  const findPerson = (id: unknown) => {
    if (typeof id !== 'string') throw new Error('Choose a valid person record.');

    const found = byId.get(id);

    if (!found) throw new Error('Person record was not found.');

    return found;
  };
  const update = (changed: Person): PeopleCommandResult => ({
    changed: [changed],
    createdIds: [],
    capability: 'edit'
  });

  if (command.type === 'create' || command.type === 'import') {
    const values: unknown[] = command.type === 'create' ? [command.person] : command.people;

    if (!Array.isArray(values) || values.length === 0 || values.length > 500) {
      throw new Error('Import between 1 and 500 people.');
    }

    const created = values.map((value) => createPeopleRecord(details(value), today));

    return {
      changed: created,
      createdIds: created.map((value) => value.id),
      capability: command.type === 'import' ? 'import' : 'edit'
    };
  }

  if (command.type === 'update-details') {
    const current = active(findPerson(command.id));
    const corrected = details(command.details);

    return update({
      ...current,
      name: corrected.name,
      kind: corrected.kind,
      phone: corrected.phone,
      neighbourhood: corrected.neighbourhood,
      recordHistory: [
        ...current.recordHistory,
        { action: 'details-corrected', recordedOn: today, note: 'Contact details updated.' }
      ]
    });
  }

  if (command.type === 'record-journey-stage') {
    const current = active(findPerson(command.id));
    const entry = command.entry;
    const previous = current.journey.at(-1);

    if (
      !isObject(entry) ||
      !isKind(entry.stage) ||
      !text(entry.note, maxText, false) ||
      !isDateOnOrBefore(entry.recordedOn, today) ||
      !previous ||
      entry.recordedOn < previous.recordedOn ||
      nextJourneyStage(current.kind) !== entry.stage
    ) {
      throw new Error('Enter the next valid journey stage.');
    }

    return update({
      ...current,
      kind: entry.stage,
      journey: [
        ...current.journey,
        { stage: entry.stage, recordedOn: entry.recordedOn, note: entry.note.trim() }
      ]
    });
  }

  if (command.type === 'set-membership') {
    const current = active(findPerson(command.id));
    const correctionNote = command.correctionNote;

    if (typeof command.recognised !== 'boolean') {
      throw new Error('Enter valid membership details.');
    }

    if (!command.recognised) {
      if (!text(correctionNote)) {
        throw new Error('Enter valid membership details.');
      }

      return membershipResult(current, {
        recognised: false,
        assimilationCompletedOn: '',
        recognisedOn: '',
        evidence: '',
        correctionNote: correctionNote.trim(),
        history: [
          ...current.membership.history,
          { action: 'corrected', recordedOn: today, note: correctionNote.trim() }
        ]
      });
    }

    const assimilationCompletedOn = command.assimilationCompletedOn;
    const recognisedOn = command.recognisedOn;
    const evidence = command.evidence;

    if (
      !isDateOnOrBefore(assimilationCompletedOn, today) ||
      !isDateOnOrBefore(recognisedOn, today) ||
      assimilationCompletedOn > recognisedOn ||
      !text(evidence)
    ) {
      throw new Error('Enter valid membership details.');
    }

    return membershipResult(current, {
      recognised: true,
      assimilationCompletedOn,
      recognisedOn,
      evidence: evidence.trim(),
      correctionNote: typeof correctionNote === 'string' ? correctionNote.trim() : '',
      history: [
        ...current.membership.history,
        { action: 'recognised', recordedOn: recognisedOn, note: evidence.trim() }
      ]
    });
  }

  if (command.type === 'merge') {
    const current = findPerson(command.id);
    const target = active(findPerson(command.targetId));

    if (current.id === target.id || current.recordState !== 'active' || !text(command.note)) {
      throw new Error('Choose an active merge target and enter a reason.');
    }

    return recordResult(current, 'merged', 'merged', today, command.note.trim(), target.id);
  }

  const current = findPerson(command.id);

  if (command.type === 'restore') {
    if (!['archived', 'transferred'].includes(current.recordState)) {
      throw new Error('Only archived or transferred records can be restored.');
    }

    return recordResult(
      current,
      'active',
      'restored',
      today,
      'Record restored to the active directory.'
    );
  }

  active(current);
  if (command.type === 'archive') {
    if (!text(command.note)) throw new Error('Enter a record note.');

    return recordResult(current, 'archived', 'archived', today, command.note.trim());
  }

  if (command.type === 'transfer') {
    if (!text(command.destination) || !text(command.note)) {
      throw new Error('Enter a transfer destination and record note.');
    }

    return recordResult(
      current,
      'transferred',
      'transferred',
      today,
      `${command.destination.trim()}: ${command.note.trim()}`
    );
  }

  throw new Error('Unsupported people command.');
}

function createPeopleRecord(value: Details, today: string): Person {
  return {
    ...createPerson(value.name, value.phone, value.neighbourhood, value.kind),
    id: crypto.randomUUID(),
    journey: [{ stage: value.kind, recordedOn: today, note: '' }],
    recordHistory: [{ action: 'created', recordedOn: today, note: 'Person record created.' }]
  };
}

function details(value: unknown): Details {
  if (
    !isObject(value) ||
    !text(value.name, 120) ||
    !text(value.phone, 32) ||
    !text(value.neighbourhood, 120, false) ||
    !isKind(value.kind)
  ) {
    throw new Error('Enter valid person details.');
  }

  const clean: Details = {
    name: value.name.trim(),
    kind: value.kind,
    phone: value.phone.trim(),
    neighbourhood: value.neighbourhood.trim()
  };

  if (Object.keys(validatePersonDetails(clean)).length)
    throw new Error('Enter valid person details.');

  return clean;
}

function membershipResult(person: Person, membership: Person['membership']): PeopleCommandResult {
  return { changed: [{ ...person, membership }], createdIds: [], capability: 'manage_membership' };
}

function recordResult(
  person: Person,
  recordState: Person['recordState'],
  action: Person['recordHistory'][number]['action'],
  recordedOn: string,
  note: string,
  relatedPersonId?: string
): PeopleCommandResult {
  return {
    changed: [
      {
        ...person,
        recordState,
        recordHistory: [...person.recordHistory, { action, recordedOn, note, relatedPersonId }]
      }
    ],
    createdIds: [],
    capability: 'manage_records'
  };
}

function active(person: Person): Person {
  if (person.recordState !== 'active') throw new Error('Only active records can be changed.');

  return person;
}

function isObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function isKind(value: unknown): value is PersonKind {
  return typeof value === 'string' && kinds.includes(value as PersonKind);
}

function text(value: unknown, maximum = maxText, required = true): value is string {
  return (
    typeof value === 'string' &&
    value.trim().length <= maximum &&
    (!required || value.trim().length > 0)
  );
}

function isDateOnOrBefore(value: unknown, latest: string): value is string {
  return typeof value === 'string' && validDate(value) && value <= latest;
}
