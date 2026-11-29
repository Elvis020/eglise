import { describe, expect, it } from 'vitest';

import type { AttendanceEvent } from '../src/lib/attendance';
import type { Person } from '../src/lib/domain';
import { relationshipRoadmap } from '../src/lib/relationship-roadmap';
import type { StudyClassRegister } from '../src/lib/study-classes';

const person: Person = {
  id: 'ama',
  name: 'Ama Owusu',
  kind: 'person',
  phone: '+233245550142',
  neighbourhood: 'Adabraka',
  journey: [
    { stage: 'first-timer', recordedOn: '2025-04-20', note: '' },
    { stage: 'visitor', recordedOn: '2025-04-13', note: '' }
  ],
  membership: {
    recognised: true,
    recognisedOn: '2025-06-01',
    assimilationCompletedOn: '2025-05-01',
    evidence: '',
    correctionNote: '',
    history: []
  },
  recordState: 'active',
  recordHistory: []
};

const attendance: AttendanceEvent[] = [
  {
    id: 'genuine-event',
    typeId: 'sunday-service',
    typeLabel: 'Sunday service',
    label: 'Sunday worship',
    date: '2025-04-06',
    startsAt: '09:00',
    leader: 'Pastor Ama',
    status: 'complete',
    attendeeIds: ['ama'],
    manualHeadcount: null,
    history: []
  },
  {
    id: 'demo-event',
    typeId: 'sunday-service',
    typeLabel: 'Sunday service',
    label: 'Demo event',
    date: '2024-01-01',
    startsAt: '09:00',
    leader: 'Pastor Ama',
    status: 'complete',
    attendeeIds: ['ama'],
    manualHeadcount: null,
    history: [],
    sampleSource: 'prototype'
  }
];

const studyRegister: StudyClassRegister = {
  classes: [
    {
      id: 'level-three',
      groupName: 'Discipleship',
      level: 3,
      startsOn: '2025-07-01',
      endsOn: '2025-08-01',
      duration: 1,
      durationUnit: 'calendar-months',
      remark: '',
      members: [
        {
          id: 'ama-level-three',
          personId: 'ama',
          stage: 3,
          stageRemark: '',
          enrolledOn: '2025-07-01',
          status: 'graduated',
          decisions: [
            {
              id: 'graduate-ama',
              decision: 'graduate',
              recordedOn: '2025-08-02',
              remark: '',
              source: {
                classId: 'level-three',
                groupName: 'Discipleship',
                level: 3,
                startsOn: '2025-07-01',
                endsOn: '2025-08-01',
                classRemark: '',
                stage: 3,
                stageRemark: ''
              }
            }
          ]
        }
      ]
    }
  ]
};

describe('relationship roadmap', () => {
  it('consolidates deliberate visitor, member, and level-three completion endpoints', () => {
    expect(relationshipRoadmap(person, attendance, studyRegister)).toEqual({
      visitor: { completed: true, date: '2025-04-06' },
      member: { completed: true, date: '2025-06-01' },
      bibleStudy: { completed: true, date: '2025-08-02' }
    });
  });

  it('does not treat an assimilation date or illustrative attendance as Bible Study completion', () => {
    const incomplete = {
      ...person,
      membership: { ...person.membership, recognised: false, recognisedOn: '' },
      journey: []
    };

    expect(relationshipRoadmap(incomplete, [attendance[1]], { classes: [] })).toEqual({
      visitor: { completed: false, date: undefined },
      member: { completed: false, date: undefined },
      bibleStudy: { completed: false, date: undefined }
    });
  });
});
