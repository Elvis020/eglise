import { validDate } from './calendar-period';

export const studyLevels = [1, 2, 3] as const;
export const MAX_STUDY_DURATION = 3660;

export type StudyLevel = (typeof studyLevels)[number];
export type StudyDurationUnit = 'days' | 'weeks' | 'calendar-months';
export type StudyMemberDecision = 'keep' | 'promote' | 'graduate';

export type StudySnapshot = {
  classId: string;
  groupName: string;
  level: StudyLevel;
  startsOn: string;
  endsOn: string;
  classRemark: string;
  stage: StudyLevel;
  stageRemark: string;
};

export type StudyDecision = {
  id: string;
  decision: StudyMemberDecision;
  recordedOn: string;
  remark: string;
  source: StudySnapshot;
  destinationClassId?: string;
};

export type StudyClassMember = {
  id: string;
  personId: string;
  stage: StudyLevel;
  stageRemark: string;
  enrolledOn: string;
  status: 'active' | 'promoted' | 'graduated';
  decisions: StudyDecision[];
  transferredFrom?: StudySnapshot;
};

export type StudyClass = {
  id: string;
  groupName: string;
  level: StudyLevel;
  startsOn: string;
  endsOn: string;
  duration: number;
  durationUnit: StudyDurationUnit;
  remark: string;
  members: StudyClassMember[];
};

export type StudyClassRegister = { classes: StudyClass[] };

export function formatStudyDate(value: string): string {
  if (!validDate(value)) return value;

  return new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC'
  }).format(new Date(`${value}T12:00:00Z`));
}

export function studyDurationLabel(duration: number, unit: StudyDurationUnit): string {
  const labels: Record<StudyDurationUnit, [string, string]> = {
    days: ['day', 'days'],
    weeks: ['week', 'weeks'],
    'calendar-months': ['calendar month', 'calendar months']
  };
  const [singular, plural] = labels[unit];

  return `${duration} ${duration === 1 ? singular : plural}`;
}

export type StudyCommand =
  | {
      type: 'create-class';
      id: string;
      groupName: string;
      level: StudyLevel;
      startsOn: string;
      duration: number;
      durationUnit: StudyDurationUnit;
      remark?: string;
    }
  | {
      type: 'edit-class';
      classId: string;
      groupName?: string;
      level?: StudyLevel;
      startsOn?: string;
      duration?: number;
      durationUnit?: StudyDurationUnit;
      remark?: string;
    }
  | {
      type: 'enrol-member';
      classId: string;
      memberId: string;
      personId: string;
      stageRemark?: string;
      enrolledOn: string;
    }
  | {
      type: 'enrol-members';
      classId: string;
      members: { memberId: string; personId: string }[];
      stageRemark?: string;
      enrolledOn: string;
    }
  | { type: 'edit-member'; classId: string; memberId: string; stageRemark?: string }
  | {
      type: 'keep-member';
      classId: string;
      memberId: string;
      decisionId: string;
      recordedOn: string;
      remark?: string;
    }
  | {
      type: 'promote-member';
      classId: string;
      memberId: string;
      decisionId: string;
      recordedOn: string;
      remark?: string;
      destinationClassId: string;
      destinationMemberId: string;
      destinationStageRemark?: string;
      destinationEnrolledOn: string;
    }
  | {
      type: 'graduate-member';
      classId: string;
      memberId: string;
      decisionId: string;
      recordedOn: string;
      remark?: string;
    };

export class StudyClassValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'StudyClassValidationError';
  }
}

export function createStudyClassRegister(): StudyClassRegister {
  return { classes: [] };
}

export function readStudyClassDates(
  input: Pick<StudyClass, 'startsOn' | 'duration' | 'durationUnit'>
): Pick<StudyClass, 'startsOn' | 'endsOn'> {
  date(input.startsOn, 'Enter a valid class start date.');
  duration(input.duration);
  unit(input.durationUnit);

  const end = new Date(`${input.startsOn}T12:00:00Z`);

  if (input.durationUnit === 'calendar-months') {
    const day = end.getUTCDate();
    const month = end.getUTCMonth() + input.duration;
    const lastDay = new Date(Date.UTC(end.getUTCFullYear(), month + 1, 0)).getUTCDate();

    end.setUTCDate(1);
    end.setUTCMonth(month);
    end.setUTCDate(Math.min(day, lastDay));
  } else {
    end.setUTCDate(end.getUTCDate() + input.duration * (input.durationUnit === 'weeks' ? 7 : 1));
  }

  return { startsOn: input.startsOn, endsOn: end.toISOString().slice(0, 10) };
}

export function applyStudyCommand(
  register: StudyClassRegister,
  command: StudyCommand,
  today: string,
  activePersonIds: ReadonlySet<string>
): StudyClassRegister {
  date(today, 'Provide today as a valid date.');

  if (!isObject(command) || typeof command.type !== 'string') {
    return fail('Unknown study command.');
  }

  switch (command.type) {
    case 'create-class':
      return createClass(register, command);
    case 'edit-class':
      return editClass(register, command);
    case 'enrol-member':
      return enrolMember(register, command, activePersonIds);
    case 'enrol-members':
      return enrolMembers(register, command, activePersonIds);
    case 'edit-member':
      return editMember(register, command);
    case 'keep-member':
      return recordDecision(register, command, today, 'keep');
    case 'promote-member':
      return promoteMember(register, command, today, activePersonIds);
    case 'graduate-member':
      return graduateMember(register, command, today);
    default:
      return fail('Unknown study command.');
  }
}

function createClass(
  register: StudyClassRegister,
  command: Extract<StudyCommand, { type: 'create-class' }>
): StudyClassRegister {
  const classId = text(command.id, 'Provide an unguessable class ID.');
  const groupName = text(command.groupName, 'Enter a group or cohort name.');

  id(classId, 'class');
  name(groupName);
  level(command.level);

  if (register.classes.some((entry) => entry.id === classId))
    fail('A class with this ID already exists.');

  const dates = readStudyClassDates(command);
  const studyClass: StudyClass = {
    id: classId,
    groupName: groupName.trim(),
    level: command.level,
    ...dates,
    duration: command.duration,
    durationUnit: command.durationUnit,
    remark: command.remark?.trim() ?? '',
    members: []
  };

  return { ...register, classes: [...register.classes, studyClass] };
}

function editClass(
  register: StudyClassRegister,
  command: Extract<StudyCommand, { type: 'edit-class' }>
): StudyClassRegister {
  const current = studyClass(register, command.classId);

  if (command.level !== undefined && command.level !== current.level && current.members.length) {
    fail('A class level cannot change after anyone has enrolled.');
  }

  if (command.level !== undefined) level(command.level);

  const groupName =
    command.groupName === undefined
      ? current.groupName
      : text(command.groupName, 'Enter a group or cohort name.').trim();
  const startsOn = command.startsOn ?? current.startsOn;
  const durationValue = command.duration ?? current.duration;
  const durationUnit = command.durationUnit ?? current.durationUnit;

  name(groupName);

  const changed: StudyClass = {
    ...current,
    groupName,
    level: command.level ?? current.level,
    duration: durationValue,
    durationUnit,
    remark: command.remark === undefined ? current.remark : optionalText(command.remark),
    ...readStudyClassDates({ startsOn, duration: durationValue, durationUnit })
  };

  return replaceClass(register, changed);
}

function enrolMember(
  register: StudyClassRegister,
  command: Extract<StudyCommand, { type: 'enrol-member' }>,
  activePersonIds: ReadonlySet<string>
): StudyClassRegister {
  const target = studyClass(register, command.classId);

  const memberId = text(command.memberId, 'Provide an unguessable member ID.');
  const personId = text(command.personId, 'Provide an unguessable person ID.');

  id(memberId, 'member');
  id(personId, 'person');
  date(command.enrolledOn, 'Enter a valid enrollment date.');

  if (!activePersonIds.has(personId)) fail('Choose an active person from the directory.');
  if (allMembers(register).some((member) => member.id === memberId))
    fail('A roster entry with this ID already exists.');
  if (target.members.some((member) => member.personId === personId))
    fail('This person is already on this class roster.');
  if (
    allMembers(register).some(
      (member) => member.personId === personId && member.status === 'graduated'
    )
  )
    fail('A graduated person cannot enroll in another study class.');
  if (
    allMembers(register).some(
      (member) => member.personId === personId && member.status === 'active'
    )
  )
    fail('A person cannot be active in two study classes at the same time.');

  const member: StudyClassMember = {
    id: memberId,
    personId,
    stage: target.level,
    stageRemark: optionalText(command.stageRemark),
    enrolledOn: command.enrolledOn,
    status: 'active',
    decisions: []
  };

  return replaceClass(register, { ...target, members: [...target.members, member] });
}

function enrolMembers(
  register: StudyClassRegister,
  command: Extract<StudyCommand, { type: 'enrol-members' }>,
  activePersonIds: ReadonlySet<string>
): StudyClassRegister {
  if (!Array.isArray(command.members) || command.members.length === 0) {
    fail('Choose at least one person to enroll.');
  }

  let updated = register;

  for (const entry of command.members) {
    const member = batchMember(entry);

    updated = enrolMember(
      updated,
      {
        type: 'enrol-member',
        classId: command.classId,
        memberId: member.memberId,
        personId: member.personId,
        stageRemark: command.stageRemark,
        enrolledOn: command.enrolledOn
      },
      activePersonIds
    );
  }

  return updated;
}

function batchMember(value: unknown): { memberId: string; personId: string } {
  if (
    !isObject(value) ||
    typeof value.memberId !== 'string' ||
    typeof value.personId !== 'string'
  ) {
    fail('Provide valid people for batch enrollment.');
  }

  return { memberId: value.memberId, personId: value.personId };
}

function editMember(
  register: StudyClassRegister,
  command: Extract<StudyCommand, { type: 'edit-member' }>
): StudyClassRegister {
  const target = studyClass(register, command.classId);
  const current = classMember(target, command.memberId);

  return replaceClass(
    register,
    replaceMember(target, {
      ...current,
      stageRemark:
        command.stageRemark === undefined ? current.stageRemark : optionalText(command.stageRemark)
    })
  );
}

function recordDecision(
  register: StudyClassRegister,
  command: Extract<StudyCommand, { type: 'keep-member' }>,
  today: string,
  decision: 'keep'
): StudyClassRegister {
  const target = studyClass(register, command.classId);
  const current = activeMember(target, command.memberId);

  transition(target, current, command.recordedOn, today);
  id(command.decisionId, 'decision');
  uniqueDecisionId(register, command.decisionId);

  return replaceClass(
    register,
    replaceMember(target, {
      ...current,
      decisions: [...current.decisions, decisionRecord(decision, target, current, command)]
    })
  );
}

function promoteMember(
  register: StudyClassRegister,
  command: Extract<StudyCommand, { type: 'promote-member' }>,
  today: string,
  activePersonIds: ReadonlySet<string>
): StudyClassRegister {
  const source = studyClass(register, command.classId);
  const current = activeMember(source, command.memberId);
  const destination = studyClass(register, command.destinationClassId);

  transition(source, current, command.recordedOn, today);
  id(command.decisionId, 'decision');
  id(command.destinationMemberId, 'member');
  uniqueDecisionId(register, command.decisionId);
  date(command.destinationEnrolledOn, 'Enter a valid destination enrollment date.');

  if (!activePersonIds.has(current.personId))
    fail('The person is no longer active in the directory.');
  if (destination.level !== source.level + 1)
    fail('Choose a class at the next study level for promotion.');
  if (destination.members.some((member) => member.personId === current.personId))
    fail('This person is already on the selected next-level roster.');
  if (allMembers(register).some((member) => member.id === command.destinationMemberId))
    fail('A roster entry with this ID already exists.');

  const promoted: StudyClassMember = {
    ...current,
    status: 'promoted',
    decisions: [
      ...current.decisions,
      { ...decisionRecord('promote', source, current, command), destinationClassId: destination.id }
    ]
  };
  const enrolled: StudyClassMember = {
    id: command.destinationMemberId,
    personId: current.personId,
    stage: destination.level,
    stageRemark: command.destinationStageRemark?.trim() ?? '',
    enrolledOn: command.destinationEnrolledOn,
    status: 'active',
    decisions: [],
    transferredFrom: snapshot(source, current)
  };

  return replaceClasses(register, [
    replaceMember(source, promoted),
    { ...destination, members: [...destination.members, enrolled] }
  ]);
}

function graduateMember(
  register: StudyClassRegister,
  command: Extract<StudyCommand, { type: 'graduate-member' }>,
  today: string
): StudyClassRegister {
  const target = studyClass(register, command.classId);
  const current = activeMember(target, command.memberId);

  transition(target, current, command.recordedOn, today);
  id(command.decisionId, 'decision');
  uniqueDecisionId(register, command.decisionId);

  if (target.level !== 3) fail('Only a level 3 class can graduate a person.');

  return replaceClass(
    register,
    replaceMember(target, {
      ...current,
      status: 'graduated',
      decisions: [...current.decisions, decisionRecord('graduate', target, current, command)]
    })
  );
}

function decisionRecord(
  decision: StudyMemberDecision,
  target: StudyClass,
  current: StudyClassMember,
  command: { decisionId: string; recordedOn: string; remark?: string }
): StudyDecision {
  const recordedOn = command.recordedOn;

  date(recordedOn, 'Enter a valid decision date.');

  return {
    id: text(command.decisionId, 'Provide an unguessable decision ID.'),
    decision,
    recordedOn,
    remark: optionalText(command.remark),
    source: snapshot(target, current)
  };
}

function snapshot(target: StudyClass, current: StudyClassMember): StudySnapshot {
  return {
    classId: target.id,
    groupName: target.groupName,
    level: target.level,
    startsOn: target.startsOn,
    endsOn: target.endsOn,
    classRemark: target.remark,
    stage: current.stage,
    stageRemark: current.stageRemark
  };
}

function replaceClass(register: StudyClassRegister, changed: StudyClass): StudyClassRegister {
  return {
    ...register,
    classes: register.classes.map((entry) => (entry.id === changed.id ? changed : entry))
  };
}

function replaceClasses(register: StudyClassRegister, changes: StudyClass[]): StudyClassRegister {
  const byId = new Map(changes.map((entry) => [entry.id, entry]));

  return { ...register, classes: register.classes.map((entry) => byId.get(entry.id) ?? entry) };
}

function replaceMember(target: StudyClass, changed: StudyClassMember): StudyClass {
  return {
    ...target,
    members: target.members.map((entry) => (entry.id === changed.id ? changed : entry))
  };
}

function studyClass(register: StudyClassRegister, classId: string): StudyClass {
  const found = register.classes.find((entry) => entry.id === classId);

  if (!found) fail('Study class not found.');

  return found;
}

function classMember(target: StudyClass, memberId: string): StudyClassMember {
  const found = target.members.find((entry) => entry.id === memberId);

  if (!found) fail('Study class member not found.');

  return found;
}

function activeMember(target: StudyClass, memberId: string): StudyClassMember {
  const found = classMember(target, memberId);

  if (found.status !== 'active') fail('This roster entry is no longer active.');

  return found;
}

function allMembers(register: StudyClassRegister): StudyClassMember[] {
  return register.classes.flatMap((entry) => entry.members);
}

function transition(
  target: StudyClass,
  member: StudyClassMember,
  recordedOn: string,
  today: string
): void {
  date(recordedOn, 'Enter a valid decision date.');
  if (recordedOn > today) fail('A decision cannot be recorded in the future.');
  if (recordedOn < member.enrolledOn) fail('A decision cannot predate this person’s enrollment.');
  if (recordedOn < target.endsOn)
    fail('A class decision can only be recorded on or after the class end date.');
  const latest = member.decisions
    .map((decision) => decision.recordedOn)
    .sort()
    .at(-1);

  if (latest && recordedOn < latest)
    fail('A decision cannot be backdated before recorded history.');
}

function uniqueDecisionId(register: StudyClassRegister, value: string): void {
  if (
    allMembers(register)
      .flatMap((member) => member.decisions)
      .some((decision) => decision.id === value)
  )
    fail('A decision with this ID already exists.');
}

function id(value: unknown, label: string): asserts value is string {
  text(value, `Provide an unguessable ${label} ID.`);
}
function name(value: unknown): asserts value is string {
  text(value, 'Enter a group or cohort name.');
}
function level(value: number): asserts value is StudyLevel {
  if (!studyLevels.includes(value as StudyLevel)) fail('Choose study level 1, 2, or 3.');
}
function duration(value: unknown): asserts value is number {
  if (
    typeof value !== 'number' ||
    !Number.isInteger(value) ||
    value <= 0 ||
    value > MAX_STUDY_DURATION
  ) {
    fail('Enter a duration up to 3,660.');
  }
}
function unit(value: unknown): asserts value is StudyDurationUnit {
  if (typeof value !== 'string') fail('Choose days, weeks, or calendar months.');
  if (!['days', 'weeks', 'calendar-months'].includes(value)) {
    fail('Choose days, weeks, or calendar months.');
  }
}
function date(value: unknown, message: string): asserts value is string {
  if (typeof value !== 'string' || !validDate(value)) fail(message);
}
function text(value: unknown, message: string, maximum = 500): string {
  if (typeof value !== 'string' || !value.trim() || value.trim().length > maximum) fail(message);

  return value;
}
function optionalText(value: unknown, maximum = 500): string {
  if (value === undefined) return '';
  if (typeof value !== 'string' || value.trim().length > maximum) fail('Enter valid study notes.');

  return value.trim();
}
function isObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}
function fail(message: string): never {
  throw new StudyClassValidationError(message);
}
