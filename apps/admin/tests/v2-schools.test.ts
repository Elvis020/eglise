import { get } from 'svelte/store';
import { beforeEach, describe, expect, it } from 'vitest';

import {
  addSchoolEnrollment,
  canManageSchoolEnrollments,
  canViewSchoolParticipantDetails,
  createSampleSchoolEnrollments,
  summarizeSchoolCohorts,
  summarizeSchoolEnrollments,
  updateSchoolEnrollmentStatus,
  v2SchoolEnrollments
} from '../src/lib/v2-schools';

describe('v2-schools', () => {
  beforeEach(() => {
    v2SchoolEnrollments.set(createSampleSchoolEnrollments('2026-11-30'));
  });

  it('allows admins to view details while reserving management for school facilitators', () => {
    expect(canViewSchoolParticipantDetails('school_facilitator')).toBe(true);
    expect(canViewSchoolParticipantDetails('admin')).toBe(true);
    expect(canManageSchoolEnrollments('admin')).toBe(false);
    expect(canManageSchoolEnrollments('school_facilitator')).toBe(true);
    expect(canViewSchoolParticipantDetails('owner')).toBe(false);
    expect(canViewSchoolParticipantDetails('facilitator')).toBe(false);
  });

  it('adds a Healing & Deliverance intake enrollment and updates its status', () => {
    const created = addSchoolEnrollment(
      {
        cohort: 'Cohort 2026-Q4',
        confidentialNotes: 'Private intake session completed.',
        enrolledOn: '2026-11-29',
        facilitator: 'Pastor Mensah',
        focusArea: 'Inner healing & restoration',
        participantName: 'Kofi Owusu',
        partnerName: '',
        personId: 'person-10',
        phone: '+233 24 000 1122',
        school: 'healing',
        sessionsAttended: 0,
        status: 'intake',
        totalSessions: 6
      },
      '2026-11-30'
    );

    expect(created.school).toBe('healing');
    expect(created.status).toBe('intake');

    updateSchoolEnrollmentStatus(created.id, 'completed');
    const updated = get(v2SchoolEnrollments).find((item) => item.id === created.id);

    expect(updated?.status).toBe('completed');
    expect(updated?.sessionsAttended).toBe(6);
  });

  it('summarises school enrollment counts without exposing participant details', () => {
    const healingSummary = summarizeSchoolEnrollments(get(v2SchoolEnrollments), 'healing');
    const marriageSummary = summarizeSchoolEnrollments(
      get(v2SchoolEnrollments),
      'marriage-counseling'
    );

    expect(healingSummary.total).toBe(8);
    expect(healingSummary.intake).toBe(2);
    expect(healingSummary.inProgress).toBe(3);
    expect(healingSummary.completed).toBe(3);
    expect(marriageSummary.total).toBe(8);
    expect(marriageSummary.intake).toBe(2);
    expect(marriageSummary.inProgress).toBe(3);
    expect(marriageSummary.completed).toBe(3);
  });

  it('returns cohort aggregates without participant details and scopes them to the school', () => {
    const records = get(v2SchoolEnrollments);
    const cohorts = summarizeSchoolCohorts(records, 'healing');
    const q4 = cohorts.find((cohort) => cohort.cohort === 'Cohort 2026-Q4');

    expect(q4).toEqual({
      cohort: 'Cohort 2026-Q4',
      total: 5,
      intake: 2,
      inProgress: 3,
      completed: 0,
      sessionsAttended: 10,
      sessionsPlanned: 30,
      sessionsRemaining: 20,
      facilitators: [
        { name: 'Deaconess Akua', total: 2, active: 2 },
        { name: 'Elder Owusu', total: 1, active: 1 },
        { name: 'Pastor Mensah', total: 2, active: 2 }
      ],
      focusAreas: [
        { name: 'Deliverance ministry', total: 1 },
        { name: 'Foundations & prayer support', total: 1 },
        { name: 'Grief & trauma care', total: 1 },
        { name: 'Inner healing & restoration', total: 2 }
      ]
    });
    expect(JSON.stringify(cohorts)).not.toContain(records[0].participantName);
    expect(JSON.stringify(cohorts)).not.toContain(records[0].confidentialNotes);
    const marriageQ3 = summarizeSchoolCohorts(records, 'marriage-counseling').find(
      (cohort) => cohort.cohort === 'Couples 2026-Q3'
    );

    expect(marriageQ3).toMatchObject({
      completed: 2,
      sessionsAttended: 16,
      sessionsPlanned: 16,
      sessionsRemaining: 0
    });
    expect(summarizeSchoolCohorts([], 'healing')).toEqual([]);
  });
});
