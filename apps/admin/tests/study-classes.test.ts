import { describe, expect, it } from 'vitest';

import {
  applyStudyCommand,
  createStudyClassRegister,
  readStudyClassDates
} from '../src/lib/study-classes';

const people = new Set(['ama']);

function withClasses() {
  let register = createStudyClassRegister();

  register = applyStudyCommand(
    register,
    {
      type: 'create-class',
      id: 'class-one',
      groupName: 'Spring cohort',
      level: 1,
      startsOn: '2026-01-31',
      duration: 1,
      durationUnit: 'calendar-months'
    },
    '2026-03-01',
    people
  );
  register = applyStudyCommand(
    register,
    {
      type: 'create-class',
      id: 'class-two',
      groupName: 'Summer cohort',
      level: 2,
      startsOn: '2026-03-01',
      duration: 4,
      durationUnit: 'weeks'
    },
    '2026-03-01',
    people
  );

  return register;
}

describe('study class register', () => {
  it('calculates shared end dates and clamps calendar-month ends', () => {
    expect(
      readStudyClassDates({ startsOn: '2028-01-31', duration: 1, durationUnit: 'calendar-months' })
    ).toEqual({ startsOn: '2028-01-31', endsOn: '2028-02-29' });
  });

  it('enrolls several eligible people in one command', () => {
    const register = applyStudyCommand(
      withClasses(),
      {
        type: 'enrol-members',
        classId: 'class-one',
        members: [
          { memberId: 'member-ama', personId: 'ama' },
          { memberId: 'member-kojo', personId: 'kojo' }
        ],
        stageRemark: 'Foundation study',
        enrolledOn: '2026-01-31'
      },
      '2026-03-01',
      new Set(['ama', 'kojo'])
    );

    expect(register.classes[0].members).toMatchObject([
      { id: 'member-ama', personId: 'ama', stage: 1, stageRemark: 'Foundation study' },
      { id: 'member-kojo', personId: 'kojo', stage: 1, stageRemark: 'Foundation study' }
    ]);
  });

  it('rejects an invalid or duplicate later batch entry without changing the register', () => {
    const register = withClasses();
    const command = {
      type: 'enrol-members' as const,
      classId: 'class-one',
      members: [
        { memberId: 'member-ama', personId: 'ama' },
        { memberId: 'member-duplicate', personId: 'ama' }
      ],
      enrolledOn: '2026-01-31'
    };

    expect(() => applyStudyCommand(register, command, '2026-03-01', people)).toThrow(
      'already on this class roster'
    );
    expect(register.classes[0].members).toEqual([]);

    expect(() =>
      applyStudyCommand(
        register,
        { ...command, members: [{ memberId: 'member-ama', personId: 'ama' }, null] } as never,
        '2026-03-01',
        people
      )
    ).toThrow('valid people');
    expect(register.classes[0].members).toEqual([]);
  });

  it('continues to support enrolling one person at a time', () => {
    const register = applyStudyCommand(
      withClasses(),
      {
        type: 'enrol-member',
        classId: 'class-one',
        memberId: 'member-ama',
        personId: 'ama',
        enrolledOn: '2026-01-31'
      },
      '2026-03-01',
      people
    );

    expect(register.classes[0].members).toMatchObject([{ id: 'member-ama', personId: 'ama' }]);
  });

  it('records keep decisions and promotes to only the selected next-level class', () => {
    let register = withClasses();

    register = applyStudyCommand(
      register,
      {
        type: 'enrol-member',
        classId: 'class-one',
        memberId: 'member-one',
        personId: 'ama',
        stageRemark: 'Foundation topic',
        enrolledOn: '2026-01-31'
      },
      '2026-03-01',
      people
    );
    register = applyStudyCommand(
      register,
      {
        type: 'keep-member',
        classId: 'class-one',
        memberId: 'member-one',
        decisionId: 'keep-one',
        recordedOn: '2026-02-28',
        remark: 'Continue'
      },
      '2026-03-01',
      people
    );
    register = applyStudyCommand(
      register,
      {
        type: 'promote-member',
        classId: 'class-one',
        memberId: 'member-one',
        decisionId: 'promote-one',
        recordedOn: '2026-02-28',
        destinationClassId: 'class-two',
        destinationMemberId: 'member-two',
        destinationStageRemark: 'Transferred',
        destinationEnrolledOn: '2026-03-01'
      },
      '2026-03-01',
      people
    );

    expect(register.classes[0].members[0]).toMatchObject({
      status: 'promoted',
      stage: 1,
      decisions: [
        { decision: 'keep' },
        { decision: 'promote', source: { stageRemark: 'Foundation topic' } }
      ]
    });
    expect(register.classes[1].members[0]).toMatchObject({
      status: 'active',
      stage: 2,
      transferredFrom: { level: 1 }
    });
  });

  it('blocks level changes after enrolment, future decisions, and malformed commands', () => {
    let register = withClasses();

    register = applyStudyCommand(
      register,
      {
        type: 'enrol-member',
        classId: 'class-one',
        memberId: 'member-one',
        personId: 'ama',
        enrolledOn: '2026-01-31'
      },
      '2026-03-01',
      people
    );
    expect(() =>
      applyStudyCommand(
        register,
        { type: 'edit-class', classId: 'class-one', level: 2 },
        '2026-03-01',
        people
      )
    ).toThrow('cannot change');
    expect(() =>
      applyStudyCommand(
        register,
        {
          type: 'keep-member',
          classId: 'class-one',
          memberId: 'member-one',
          decisionId: 'future',
          recordedOn: '2026-03-02'
        },
        '2026-03-01',
        people
      )
    ).toThrow('future');
    expect(() =>
      applyStudyCommand(register, { type: 'wrong' } as never, '2026-03-01', people)
    ).toThrow('Unknown');
  });

  it('rejects an overlong stage remark when editing a member', () => {
    let register = withClasses();

    register = applyStudyCommand(
      register,
      {
        type: 'enrol-member',
        classId: 'class-one',
        memberId: 'member-one',
        personId: 'ama',
        enrolledOn: '2026-01-31'
      },
      '2026-03-01',
      people
    );

    expect(() =>
      applyStudyCommand(
        register,
        {
          type: 'edit-member',
          classId: 'class-one',
          memberId: 'member-one',
          stageRemark: 'a'.repeat(501)
        },
        '2026-03-01',
        people
      )
    ).toThrow('valid study notes');
  });
});

describe('individual decisions at the shared class end', () => {
  const members = new Set(['ama', 'kojo']);
  const today = '2026-06-15';

  function eligibleClass() {
    let register = withClasses();

    register = applyStudyCommand(
      register,
      {
        type: 'enrol-member',
        classId: 'class-one',
        memberId: 'ama1',
        personId: 'ama',
        enrolledOn: '2026-02-26'
      },
      today,
      members
    );

    return register;
  }

  it('keeps a late joiner enrolled until an admin decides, including when another class has started', () => {
    const register = eligibleClass();
    const keep = {
      type: 'keep-member' as const,
      classId: 'class-one',
      memberId: 'ama1',
      decisionId: 'review',
      recordedOn: '2026-02-27'
    };

    expect(() => applyStudyCommand(register, keep, today, members)).toThrow();
    const reviewed = applyStudyCommand(
      register,
      { ...keep, recordedOn: '2026-02-28' },
      today,
      members
    );

    expect(reviewed.classes[0].members[0].status).toBe('active');
    expect(() =>
      applyStudyCommand(
        reviewed,
        {
          type: 'enrol-member',
          classId: 'class-two',
          memberId: 'ama2',
          personId: 'ama',
          enrolledOn: today
        },
        today,
        members
      )
    ).toThrow();
    expect(() =>
      applyStudyCommand(
        reviewed,
        {
          type: 'graduate-member',
          classId: 'class-one',
          memberId: 'ama1',
          decisionId: 'finish',
          recordedOn: today
        },
        today,
        members
      )
    ).toThrow();
  });

  it('requires the final-level review before graduation and preserves the final remark', () => {
    let register = applyStudyCommand(
      eligibleClass(),
      {
        type: 'create-class',
        id: 'three',
        groupName: 'Third class',
        level: 3,
        startsOn: '2026-05-01',
        duration: 1,
        durationUnit: 'calendar-months'
      },
      today,
      members
    );

    register = applyStudyCommand(
      register,
      {
        type: 'enrol-member',
        classId: 'three',
        memberId: 'kojo3',
        personId: 'kojo',
        stageRemark: 'Final presentation completed.',
        enrolledOn: '2026-05-21'
      },
      today,
      members
    );
    const graduate = {
      type: 'graduate-member' as const,
      classId: 'three',
      memberId: 'kojo3',
      decisionId: 'graduation',
      recordedOn: '2026-05-31'
    };

    expect(() => applyStudyCommand(register, graduate, today, members)).toThrow();
    register = applyStudyCommand(
      register,
      { ...graduate, recordedOn: '2026-06-01' },
      today,
      members
    );
    expect(register.classes[2].members[0]).toMatchObject({
      status: 'graduated',
      decisions: [
        { decision: 'graduate', source: { stageRemark: 'Final presentation completed.' } }
      ]
    });
    expect(() =>
      applyStudyCommand(
        register,
        {
          type: 'enrol-member',
          classId: 'class-one',
          personId: 'kojo',
          memberId: 'kojo1',
          enrolledOn: today
        },
        today,
        members
      )
    ).toThrow();
  });
});
