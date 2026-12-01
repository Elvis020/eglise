import { get } from 'svelte/store';
import { beforeEach, describe, expect, it } from 'vitest';

import {
  addSchoolEnrollment,
  canViewSchoolParticipantDetails,
  createSampleSchoolEnrollments,
  summarizeSchoolEnrollments,
  updateSchoolEnrollmentStatus,
  v2SchoolEnrollments
} from '../src/lib/v2-schools';

describe('v2-schools', () => {
  beforeEach(() => {
    v2SchoolEnrollments.set(createSampleSchoolEnrollments('2026-11-30'));
  });

  it('restricts Healing & Deliverance and Marriage Counseling participant details to school_facilitator', () => {
    expect(canViewSchoolParticipantDetails('school_facilitator')).toBe(true);
    expect(canViewSchoolParticipantDetails('admin')).toBe(false);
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
});
