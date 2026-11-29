import { createClient } from '@supabase/supabase-js';

const PERSON_PREFIX = 'hosted-demo-person-20261128-';
const SEEDED_CLASS_PREFIX = 'active-bible-study-cohort-';
const CLASS_COUNT = 10;
const MEMBERS_PER_CLASS = 100;
const REQUIRED_MEMBER_COUNT = CLASS_COUNT * MEMBERS_PER_CLASS;
const EXPECTED_DIRECTORY_COUNT = 5_000;
const PAGE_SIZE = 500;
const apply = process.argv.slice(2).includes('--apply');
const unknownArguments = process.argv.slice(2).filter((argument) => argument !== '--apply');

if (unknownArguments.length) {
  stop('Usage: node --env-file=.env.local scripts/seed-study-classes.mjs [--apply]');
}

const supabaseUrl = process.env.SUPABASE_URL?.trim();
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();

if (!supabaseUrl || !serviceRoleKey) {
  stop('Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env.local.');
}

const client = createClient(supabaseUrl, serviceRoleKey, {
  auth: { autoRefreshToken: false, persistSession: false }
});

const workspaceIds = await listWorkspaceIds();
const candidates = await matchingWorkspaces(workspaceIds);

if (candidates.length !== 1) {
  stop(
    `Expected one complete synthetic directory workspace; found ${candidates.length}. No changes were made.`
  );
}

const workspaceId = candidates[0].workspaceId;
const ownerId = await activeOwnerId(workspaceId);
const studySnapshot = await studyRegister(workspaceId);
const expectedPeopleVersion = await peopleVersion(workspaceId);
const existingClasses = readClasses(studySnapshot.register);
const seededClasses = existingClasses.filter(
  (entry) => typeof entry.id === 'string' && entry.id.startsWith(SEEDED_CLASS_PREFIX)
);

if (seededClasses.length === CLASS_COUNT) {
  if (!validSeededClasses(seededClasses)) {
    stop('The existing seeded study classes are incomplete or unsafe. No changes were made.');
  }

  console.log('Study seed is already complete. No changes were made.');
  process.exit(0);
}

if (seededClasses.length > 0) {
  stop(
    `Found ${seededClasses.length} of ${CLASS_COUNT} seeded study classes. No changes were made.`
  );
}

const people = await activeSyntheticPeople(workspaceId);
const registeredPersonIds = enrolledPersonIds(existingClasses);
const eligiblePeople = people.filter((person) => !registeredPersonIds.has(person.personId));

if (eligiblePeople.length < REQUIRED_MEMBER_COUNT) {
  stop(
    `Only ${eligiblePeople.length} eligible active synthetic people are available; ${REQUIRED_MEMBER_COUNT} are required. No changes were made.`
  );
}

const currentDate = new Date().toISOString().slice(0, 10);
const register = {
  classes: [
    ...existingClasses,
    ...seedClasses(eligiblePeople.slice(0, REQUIRED_MEMBER_COUNT), currentDate)
  ]
};

if (!apply) {
  console.log(
    `Dry run: one eligible workspace has ${eligiblePeople.length} eligible active synthetic people. ` +
      `Would add ${CLASS_COUNT} current one-month Bible Study classes with ${MEMBERS_PER_CLASS} members each.`
  );
  console.log(
    'Run node --env-file=.env.local scripts/seed-study-classes.mjs --apply to save this exact seed.'
  );
  process.exit(0);
}

const { error: saveError } = await client.rpc('save_workspace_study', {
  candidate_workspace_id: workspaceId,
  actor_user_id: ownerId,
  expected_study_version: studySnapshot.version,
  expected_people_version: expectedPeopleVersion,
  study_register: register
});

if (saveError) stop('Could not save the study register. No completion was reported.');

const persisted = await studyRegister(workspaceId);
const persistedSeededClasses = readClasses(persisted.register).filter(
  (entry) => typeof entry.id === 'string' && entry.id.startsWith(SEEDED_CLASS_PREFIX)
);

if (!validSeededClasses(persistedSeededClasses)) {
  stop('Study seed could not be verified after saving. Review the register before retrying.');
}

console.log(
  `Added ${CLASS_COUNT} current Bible Study classes with ${MEMBERS_PER_CLASS} members each.`
);

async function listWorkspaceIds() {
  const ids = [];

  for (let start = 0; ; start += PAGE_SIZE) {
    const { data, error } = await client
      .from('workspaces')
      .select('id')
      .order('id')
      .range(start, start + PAGE_SIZE - 1);

    if (error || !data) stop('Could not list workspaces. No changes were made.');

    ids.push(...data.map((workspace) => workspace.id).filter((id) => typeof id === 'string'));

    if (data.length < PAGE_SIZE) break;
  }

  return ids;
}

async function matchingWorkspaces(ids) {
  const candidates = [];

  for (const workspaceId of ids) {
    const { count, error } = await client
      .from('workspace_people')
      .select('person_id', { count: 'exact', head: true })
      .eq('workspace_id', workspaceId)
      .like('person_id', `${PERSON_PREFIX}%`);

    if (error) stop('Could not count synthetic directory records. No changes were made.');

    if (count === EXPECTED_DIRECTORY_COUNT) {
      candidates.push({ workspaceId, count });
    }
  }

  return candidates;
}

async function activeOwnerId(workspaceId) {
  const { data, error } = await client
    .from('workspace_memberships')
    .select('user_id')
    .eq('workspace_id', workspaceId)
    .eq('role', 'owner')
    .is('revoked_at', null)
    .limit(2);

  if (error || !data || data.length !== 1 || typeof data[0].user_id !== 'string') {
    stop('The eligible workspace does not have exactly one active owner. No changes were made.');
  }

  return data[0].user_id;
}

async function studyRegister(workspaceId) {
  const { data, error } = await client
    .from('workspace_study_registers')
    .select('register, version')
    .eq('workspace_id', workspaceId)
    .maybeSingle();

  if (error) stop('Could not read the study register. No changes were made.');

  return {
    register: data?.register ?? { classes: [] },
    version: asVersion(data?.version)
  };
}

async function peopleVersion(workspaceId) {
  const { data, error } = await client
    .from('workspace_people_versions')
    .select('version')
    .eq('workspace_id', workspaceId)
    .maybeSingle();

  if (error) stop('Could not read the people version. No changes were made.');

  return asVersion(data?.version);
}

async function activeSyntheticPeople(workspaceId) {
  const people = [];

  for (let start = 0; ; start += PAGE_SIZE) {
    const { data, error } = await client
      .from('workspace_people')
      .select('person_id, person')
      .eq('workspace_id', workspaceId)
      .like('person_id', `${PERSON_PREFIX}%`)
      .order('person_id')
      .range(start, start + PAGE_SIZE - 1);

    if (error || !data) stop('Could not read synthetic directory records. No changes were made.');

    people.push(
      ...data.filter(
        (entry) =>
          typeof entry.person_id === 'string' &&
          entry.person_id.startsWith(PERSON_PREFIX) &&
          entry.person?.recordState === 'active'
      )
    );

    if (data.length < PAGE_SIZE) break;
  }

  return people.map((entry) => ({ personId: entry.person_id }));
}

function readClasses(register) {
  if (!register || typeof register !== 'object' || !Array.isArray(register.classes)) {
    stop('The study register has an invalid shape. No changes were made.');
  }

  return register.classes;
}

function enrolledPersonIds(classes) {
  const ids = new Set();

  for (const studyClass of classes) {
    if (!Array.isArray(studyClass.members)) {
      stop('An existing study class has an invalid roster. No changes were made.');
    }

    for (const member of studyClass.members) {
      if (typeof member?.personId === 'string') ids.add(member.personId);
    }
  }

  return ids;
}

function seedClasses(people, startsOn) {
  return Array.from({ length: CLASS_COUNT }, (_, index) => {
    const sequence = index + 1;
    const level = sequence <= 4 ? 1 : sequence <= 7 ? 2 : 3;
    const members = people.slice(index * MEMBERS_PER_CLASS, (index + 1) * MEMBERS_PER_CLASS);

    return {
      id: `${SEEDED_CLASS_PREFIX}${String(sequence).padStart(2, '0')}`,
      groupName: `Bible Study Cohort ${String(sequence).padStart(2, '0')}`,
      level,
      startsOn,
      endsOn: addCalendarMonths(startsOn, 1),
      duration: 1,
      durationUnit: 'calendar-months',
      remark: '',
      members: members.map((person, memberIndex) => ({
        id: `${SEEDED_CLASS_PREFIX}${String(sequence).padStart(2, '0')}-member-${String(memberIndex + 1).padStart(3, '0')}`,
        personId: person.personId,
        stage: level,
        stageRemark: '',
        enrolledOn: startsOn,
        status: 'active',
        decisions: []
      }))
    };
  });
}

function validSeededClasses(classes) {
  if (classes.length !== CLASS_COUNT) return false;

  const classIds = new Set();
  const memberIds = new Set();

  for (let index = 0; index < classes.length; index += 1) {
    const studyClass = classes[index];
    const sequence = index + 1;
    const expectedId = `${SEEDED_CLASS_PREFIX}${String(sequence).padStart(2, '0')}`;
    const expectedLevel = sequence <= 4 ? 1 : sequence <= 7 ? 2 : 3;

    if (
      studyClass.id !== expectedId ||
      classIds.has(studyClass.id) ||
      studyClass.level !== expectedLevel ||
      studyClass.duration !== 1 ||
      studyClass.durationUnit !== 'calendar-months' ||
      typeof studyClass.startsOn !== 'string' ||
      studyClass.endsOn !== addCalendarMonths(studyClass.startsOn, 1) ||
      !Array.isArray(studyClass.members) ||
      studyClass.members.length !== MEMBERS_PER_CLASS
    ) {
      return false;
    }

    classIds.add(studyClass.id);

    for (const member of studyClass.members) {
      if (
        typeof member?.personId !== 'string' ||
        !member.personId.startsWith(PERSON_PREFIX) ||
        member.stage !== expectedLevel ||
        member.status !== 'active' ||
        memberIds.has(member.personId)
      ) {
        return false;
      }

      memberIds.add(member.personId);
    }
  }

  return classIds.size === CLASS_COUNT && memberIds.size === REQUIRED_MEMBER_COUNT;
}

function addCalendarMonths(date, months) {
  const end = new Date(`${date}T12:00:00Z`);
  const day = end.getUTCDate();
  const month = end.getUTCMonth() + months;
  const lastDay = new Date(Date.UTC(end.getUTCFullYear(), month + 1, 0)).getUTCDate();

  end.setUTCDate(1);
  end.setUTCMonth(month);
  end.setUTCDate(Math.min(day, lastDay));

  return end.toISOString().slice(0, 10);
}

function asVersion(value) {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : 0;
}

function stop(message) {
  console.error(message);
  process.exit(1);
}
