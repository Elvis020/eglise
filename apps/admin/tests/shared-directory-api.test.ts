import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { WorkspaceRole } from '../src/lib/access';
import type { Person } from '../src/lib/domain';
import type { StudyClassRegister } from '../src/lib/study-classes';
import { GET as readPeople, POST as changePeople } from '../src/routes/api/people/+server';
import { GET as readStudy, POST as changeStudy } from '../src/routes/api/bible-study/+server';

const { save } = vi.hoisted(() => ({ save: vi.fn() }));

vi.mock('$lib/server/supabase', () => ({
  createSupabaseAdminClient: () => ({ rpc: save })
}));

const churchId = '17171717-1717-4171-8171-171717171717';
const adminId = '22222222-2222-4222-8222-222222222222';
const classId = '33333333-3333-4333-8333-333333333333';
const memberId = '44444444-4444-4444-8444-444444444444';
const details = { name: 'Sample Learner', kind: 'person', phone: '0241234567', neighbourhood: '' };

let people: Person[];
let register: StudyClassRegister;
let peopleVersion: number;
let studyVersion: number;

function event(role: WorkspaceRole, command?: unknown, version = 0) {
  const request = new Request('http://eglise.test/api', {
    method: command ? 'POST' : 'GET',
    headers: { 'content-type': 'application/json', origin: 'http://eglise.test' },
    body: command ? JSON.stringify({ command, version }) : undefined
  });
  const rpc = vi.fn(async (name: string, input: { candidate_workspace_id: string }) => {
    expect(input.candidate_workspace_id).toBe(churchId);

    if (name === 'read_workspace_people')
      return { data: { people, version: peopleVersion }, error: null };
    if (name === 'read_workspace_study')
      return { data: { register, version: studyVersion }, error: null };

    throw new Error('Unexpected read RPC');
  });

  return {
    request,
    url: new URL(request.url),
    locals: { user: { id: adminId }, workspace: { id: churchId, role }, supabase: { rpc } }
  } as never;
}

beforeEach(() => {
  people = [];
  register = { classes: [] };
  peopleVersion = 0;
  studyVersion = 0;
  save.mockReset();
  save.mockImplementation(async (name, input) => {
    expect(input.candidate_workspace_id).toBe(churchId);
    expect(input.actor_user_id).toBe(adminId);

    if (name === 'save_workspace_people') {
      expect(input.expected_people_version).toBe(peopleVersion);
      const byId = new Map(people.map((person) => [person.id, person]));

      for (const person of input.changed_people as Person[]) byId.set(person.id, person);
      people = [...byId.values()];
      peopleVersion += 1;

      return { data: { people, version: peopleVersion }, error: null };
    }

    expect(name).toBe('save_workspace_study');
    expect(input.expected_people_version).toBe(peopleVersion);
    expect(input.expected_study_version).toBe(studyVersion);
    register = input.study_register;
    studyVersion += 1;

    return { data: { register, version: studyVersion }, error: null };
  });
});

describe('shared People and Bible Study register', () => {
  it.each(['facilitator', 'school_facilitator'] as const)(
    'uses create-only intake for an assigned %s',
    async (role) => {
      save.mockResolvedValueOnce({ data: { people: [], version: 1 }, error: null });

      const response = await changePeople(event(role, { type: 'create', person: details }));

      expect(response.status).toBe(200);
      expect(save).toHaveBeenCalledWith('create_workspace_person', {
        candidate_workspace_id: churchId,
        actor_user_id: adminId,
        expected_people_version: 0,
        new_person: expect.objectContaining({ ...details, recordState: 'active' })
      });

      const edit = await changePeople(
        event(role, { type: 'update-details', id: memberId, details })
      );
      const bulk = await changePeople(event(role, { type: 'import', people: [details] }));

      expect(edit.status).toBe(403);
      expect(bulk.status).toBe(403);
      expect(save).toHaveBeenCalledTimes(1);
      expect((await readStudy(event(role))).status).toBe(403);
    }
  );

  it('lets an assigned admin use the shared study register', async () => {
    expect((await readStudy(event('admin'))).status).toBe(200);
  });

  it('accepts the membership recognition payload sent by the UI', async () => {
    const created = await changePeople(event('people_editor', { type: 'create', person: details }));
    const { createdIds } = await created.json();

    const recognised = await changePeople(
      event(
        'people_administrator',
        {
          type: 'set-membership',
          id: createdIds[0],
          recognised: true,
          assimilationCompletedOn: '2025-01-02',
          recognisedOn: '2025-01-03',
          evidence: 'Membership register'
        },
        1
      )
    );

    expect(recognised.status).toBeLessThan(300);
    expect((await recognised.json()).people[0].membership).toMatchObject({
      recognised: true,
      correctionNote: '',
      assimilationCompletedOn: '2025-01-02',
      recognisedOn: '2025-01-03'
    });
  });

  it('uses the directory identity across independent requests and returns the saved roster on reload', async () => {
    const created = await changePeople(event('people_editor', { type: 'create', person: details }));

    expect(created.status).toBeLessThan(300);
    const { createdIds } = await created.json();
    const personId = createdIds[0];

    expect((await (await readPeople(event('people_viewer'))).json()).people[0].id).toBe(personId);
    const createdClass = await changeStudy(
      event('owner', {
        type: 'create-class',
        id: classId,
        groupName: 'Foundations',
        level: 1,
        startsOn: '2025-01-31',
        duration: 1,
        durationUnit: 'calendar-months'
      })
    );

    expect(createdClass.status).toBeLessThan(300);
    const enrolled = await changeStudy(
      event(
        'people_administrator',
        {
          type: 'enrol-member',
          classId,
          memberId,
          personId,
          stageRemark: 'Joined in week two.',
          enrolledOn: '2025-02-10'
        },
        1
      )
    );

    expect(enrolled.status).toBeLessThan(300);
    const reloaded = await readStudy(event('owner'));

    expect(reloaded.headers.get('cache-control')).toContain('no-store');
    expect((await reloaded.json()).register.classes[0]).toMatchObject({
      endsOn: '2025-02-28',
      members: [{ personId, stageRemark: 'Joined in week two.' }]
    });
  });

  it('limits class rosters, directory writes and membership decisions to their respective roles', async () => {
    expect((await readStudy(event('people_editor'))).status).toBe(403);
    expect((await readStudy(event('people_viewer'))).status).toBe(403);
    expect(
      (await changePeople(event('people_viewer', { type: 'create', person: details }))).status
    ).toBe(403);
    expect(
      (
        await changePeople(
          event('people_editor', {
            type: 'set-membership',
            id: memberId,
            recognised: false,
            correctionNote: 'Corrected'
          })
        )
      ).status
    ).toBe(403);
    expect(save).not.toHaveBeenCalled();
  });

  it('enrolls a selection in one versioned study write and rejects an invalid batch entirely', async () => {
    await changePeople(event('people_editor', { type: 'create', person: details }));
    await changePeople(
      event(
        'people_editor',
        { type: 'create', person: { ...details, name: 'Second Learner', phone: '0241234568' } },
        1
      )
    );
    await changeStudy(
      event('owner', {
        type: 'create-class',
        id: classId,
        groupName: 'Foundations',
        level: 1,
        startsOn: '2025-01-31',
        duration: 1,
        durationUnit: 'calendar-months'
      })
    );
    save.mockClear();

    const command = {
      type: 'enrol-members',
      classId,
      members: people.map((person) => ({ memberId: crypto.randomUUID(), personId: person.id })),
      enrolledOn: '2025-02-10',
      stageRemark: 'Joined together.'
    };
    const rejected = await changeStudy(
      event(
        'owner',
        { ...command, members: [command.members[0], { memberId, personId: 'unknown-person' }] },
        1
      )
    );

    expect(rejected.status).toBe(400);
    expect(save).not.toHaveBeenCalled();
    expect(register.classes[0].members).toEqual([]);

    const enrolled = await changeStudy(event('people_administrator', command, 1));

    expect(enrolled.status).toBe(200);
    expect(save).toHaveBeenCalledTimes(1);
    expect((await enrolled.json()).version).toBe(2);
    expect(register.classes[0].members).toMatchObject(
      command.members.map(({ personId }) => ({ personId, stageRemark: 'Joined together.' }))
    );
  });

  it('requires the current version and leaves an invalid import entirely unsaved', async () => {
    peopleVersion = 1;

    expect(
      (await changePeople(event('owner', { type: 'create', person: details }, 0))).status
    ).toBe(409);
    expect(
      (
        await changePeople(
          event('owner', { type: 'import', people: [details, { ...details, phone: 'invalid' }] }, 1)
        )
      ).status
    ).toBe(400);
    expect(save).not.toHaveBeenCalled();
  });
});
