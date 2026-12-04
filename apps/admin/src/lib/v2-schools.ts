import { writable } from 'svelte/store';
import { todayIso, validDate } from '$lib/calendar-period';
import type { V2Role } from '$lib/v2-roles';

export type SchoolKind = 'healing' | 'marriage-counseling';
export type SchoolEnrollmentStatus = 'intake' | 'in-progress' | 'completed';

export type SchoolEnrollment = {
  cohort: string;
  confidentialNotes: string;
  enrolledOn: string;
  facilitator: string;
  focusArea: string;
  id: string;
  participantName: string;
  partnerName: string;
  partnerPersonId?: string;
  personId: string;
  phone: string;
  school: SchoolKind;
  sessionsAttended: number;
  status: SchoolEnrollmentStatus;
  totalSessions: number;
};

export type NewSchoolEnrollmentInput = Omit<SchoolEnrollment, 'id'>;

export const schoolStatusOptions: { label: string; value: SchoolEnrollmentStatus }[] = [
  { label: 'Intake', value: 'intake' },
  { label: 'In progress', value: 'in-progress' },
  { label: 'Completed', value: 'completed' }
];

export const healingFocusAreas: { label: string; value: string }[] = [
  { label: 'Inner healing & restoration', value: 'Inner healing & restoration' },
  { label: 'Deliverance ministry', value: 'Deliverance ministry' },
  { label: 'Grief & trauma care', value: 'Grief & trauma care' },
  { label: 'Foundations & prayer support', value: 'Foundations & prayer support' }
];

export const marriageFocusAreas: { label: string; value: string }[] = [
  { label: 'Pre-marital counseling', value: 'Pre-marital counseling' },
  { label: 'Marriage enrichment', value: 'Marriage enrichment' },
  { label: 'Couples restoration', value: 'Couples restoration' },
  { label: 'Family foundations', value: 'Family foundations' }
];

export function schoolStatusLabel(status: SchoolEnrollmentStatus): string {
  return schoolStatusOptions.find((item) => item.value === status)?.label ?? 'Intake';
}

export function canViewSchoolParticipantDetails(role: V2Role): boolean {
  return role === 'admin' || role === 'school_facilitator';
}

export function canManageSchoolEnrollments(role: V2Role): boolean {
  return role === 'school_facilitator';
}

export function createSampleSchoolEnrollments(today = todayIso()): SchoolEnrollment[] {
  return [
    {
      id: 'school-hd-1',
      school: 'healing',
      personId: 'person-2',
      participantName: 'Kwesi Boateng',
      phone: '+233 24 412 8890',
      enrolledOn: today,
      cohort: 'Cohort 2026-Q4',
      facilitator: 'Pastor Mensah',
      focusArea: 'Inner healing & restoration',
      partnerName: '',
      confidentialNotes: 'Private intake completed. Weekly prayer follow-up scheduled.',
      sessionsAttended: 3,
      totalSessions: 6,
      status: 'in-progress'
    },
    {
      id: 'school-hd-2',
      school: 'healing',
      personId: 'person-5',
      participantName: 'Efua Darko',
      phone: '+233 20 882 3411',
      enrolledOn: today,
      cohort: 'Cohort 2026-Q4',
      facilitator: 'Deaconess Akua',
      focusArea: 'Deliverance ministry',
      partnerName: '',
      confidentialNotes: 'Sensitive pastoral care intake. Follow up after session 2.',
      sessionsAttended: 1,
      totalSessions: 6,
      status: 'intake'
    },
    {
      id: 'school-hd-3',
      school: 'healing',
      personId: 'person-7',
      participantName: 'Yaw Appiah',
      phone: '+233 27 553 1902',
      enrolledOn: today,
      cohort: 'Cohort 2026-Q3',
      facilitator: 'Pastor Mensah',
      focusArea: 'Foundations & prayer support',
      partnerName: '',
      confidentialNotes: 'Completed all six sessions and graduation prayer.',
      sessionsAttended: 6,
      totalSessions: 6,
      status: 'completed'
    },
    {
      id: 'school-hd-4',
      school: 'healing',
      personId: 'person-9',
      participantName: 'Akosua Frimpong',
      phone: '+233 24 618 9034',
      enrolledOn: today,
      cohort: 'Cohort 2026-Q4',
      facilitator: 'Deaconess Akua',
      focusArea: 'Grief & trauma care',
      partnerName: '',
      confidentialNotes: 'Attending bereavement care track; steady weekly progress.',
      sessionsAttended: 4,
      totalSessions: 6,
      status: 'in-progress'
    },
    {
      id: 'school-hd-5',
      school: 'healing',
      personId: 'person-11',
      participantName: 'Daniel Ansah',
      phone: '+233 24 905 2176',
      enrolledOn: today,
      cohort: 'Cohort 2026-Q4',
      facilitator: 'Pastor Mensah',
      focusArea: 'Inner healing & restoration',
      partnerName: '',
      confidentialNotes: 'Initial intake scheduled with pastoral team.',
      sessionsAttended: 0,
      totalSessions: 6,
      status: 'intake'
    },
    {
      id: 'school-hd-6',
      school: 'healing',
      personId: 'person-13',
      participantName: 'Grace Ofori',
      phone: '+233 50 442 7810',
      enrolledOn: today,
      cohort: 'Cohort 2026-Q3',
      facilitator: 'Deaconess Akua',
      focusArea: 'Deliverance ministry',
      partnerName: '',
      confidentialNotes: 'Completed deliverance ministry sessions and integrated into small group.',
      sessionsAttended: 6,
      totalSessions: 6,
      status: 'completed'
    },
    {
      id: 'school-hd-7',
      school: 'healing',
      personId: 'person-15',
      participantName: 'Samuel Tetteh',
      phone: '+233 26 739 1142',
      enrolledOn: today,
      cohort: 'Cohort 2026-Q4',
      facilitator: 'Elder Owusu',
      focusArea: 'Foundations & prayer support',
      partnerName: '',
      confidentialNotes: 'Attended two sessions; assigned prayer partner.',
      sessionsAttended: 2,
      totalSessions: 6,
      status: 'in-progress'
    },
    {
      id: 'school-hd-8',
      school: 'healing',
      personId: 'person-17',
      participantName: 'Mercy Adjei',
      phone: '+233 55 219 6640',
      enrolledOn: today,
      cohort: 'Cohort 2026-Q3',
      facilitator: 'Pastor Mensah',
      focusArea: 'Grief & trauma care',
      partnerName: '',
      confidentialNotes: 'Completed full care cohort with pastoral sign-off.',
      sessionsAttended: 6,
      totalSessions: 6,
      status: 'completed'
    },
    {
      id: 'school-mc-1',
      school: 'marriage-counseling',
      personId: 'person-1',
      participantName: 'Ama Owusu',
      phone: '+233 24 310 2201',
      enrolledOn: today,
      cohort: 'Couples 2026-Q4',
      facilitator: 'Elder Kofi & Grace',
      focusArea: 'Pre-marital counseling',
      partnerName: 'Kojo Mensah',
      partnerPersonId: 'person-3',
      confidentialNotes: 'Preparing for December ceremony; communication module complete.',
      sessionsAttended: 4,
      totalSessions: 8,
      status: 'in-progress'
    },
    {
      id: 'school-mc-2',
      school: 'marriage-counseling',
      personId: 'person-4',
      participantName: 'Abena Sarpong',
      phone: '+233 55 712 4409',
      enrolledOn: today,
      cohort: 'Couples 2026-Q4',
      facilitator: 'Elder Kofi & Grace',
      focusArea: 'Marriage enrichment',
      partnerName: 'Nii Abbey',
      partnerPersonId: 'person-2',
      confidentialNotes: 'Completed financial stewardship and family planning sessions.',
      sessionsAttended: 8,
      totalSessions: 8,
      status: 'completed'
    },
    {
      id: 'school-mc-3',
      school: 'marriage-counseling',
      personId: 'person-6',
      participantName: 'Kofi Asante',
      phone: '+233 24 811 5520',
      enrolledOn: today,
      cohort: 'Couples 2026-Q4',
      facilitator: 'Pastor & Mrs. Boadu',
      focusArea: 'Pre-marital counseling',
      partnerName: 'Yaa Serwaa',
      partnerPersonId: 'person-8',
      confidentialNotes: 'Intake completed; first session on covenant expectations scheduled.',
      sessionsAttended: 1,
      totalSessions: 8,
      status: 'intake'
    },
    {
      id: 'school-mc-4',
      school: 'marriage-counseling',
      personId: 'person-10',
      participantName: 'Emmanuel Fosu',
      phone: '+233 24 769 1502',
      enrolledOn: today,
      cohort: 'Couples 2026-Q4',
      facilitator: 'Pastor & Mrs. Boadu',
      focusArea: 'Couples restoration',
      partnerName: 'Gladys Baah',
      partnerPersonId: 'person-12',
      confidentialNotes: 'Weekly mediation and prayer check-ins progressing well.',
      sessionsAttended: 5,
      totalSessions: 8,
      status: 'in-progress'
    },
    {
      id: 'school-mc-5',
      school: 'marriage-counseling',
      personId: 'person-14',
      participantName: 'Isaac Osei',
      phone: '+233 20 534 8921',
      enrolledOn: today,
      cohort: 'Couples 2026-Q3',
      facilitator: 'Elder Kofi & Grace',
      focusArea: 'Family foundations',
      partnerName: 'Beatrice Quartey',
      partnerPersonId: 'person-16',
      confidentialNotes: 'Completed all parenting and household stewardship modules.',
      sessionsAttended: 8,
      totalSessions: 8,
      status: 'completed'
    },
    {
      id: 'school-mc-6',
      school: 'marriage-counseling',
      personId: 'person-18',
      participantName: 'Josephine Amoah',
      phone: '+233 54 308 7741',
      enrolledOn: today,
      cohort: 'Couples 2026-Q4',
      facilitator: 'Deacon & Mrs. Arthur',
      focusArea: 'Pre-marital counseling',
      partnerName: 'Michael Yeboah',
      partnerPersonId: 'person-19',
      confidentialNotes: 'Couple submitted pre-marital questionnaire; intake review next week.',
      sessionsAttended: 0,
      totalSessions: 8,
      status: 'intake'
    },
    {
      id: 'school-mc-7',
      school: 'marriage-counseling',
      personId: 'person-20',
      participantName: 'Richard Gyasi',
      phone: '+233 27 901 3345',
      enrolledOn: today,
      cohort: 'Couples 2026-Q4',
      facilitator: 'Deacon & Mrs. Arthur',
      focusArea: 'Marriage enrichment',
      partnerName: 'Priscilla Opoku',
      partnerPersonId: 'person-21',
      confidentialNotes: 'Completed 6 of 8 enrichment sessions; strong participation.',
      sessionsAttended: 6,
      totalSessions: 8,
      status: 'in-progress'
    },
    {
      id: 'school-mc-8',
      school: 'marriage-counseling',
      personId: 'person-22',
      participantName: 'Nana Yaw',
      phone: '+233 24 662 4918',
      enrolledOn: today,
      cohort: 'Couples 2026-Q3',
      facilitator: 'Pastor & Mrs. Boadu',
      focusArea: 'Pre-marital counseling',
      partnerName: 'Adwoa Mansa',
      partnerPersonId: 'person-23',
      confidentialNotes: 'Graduated from pre-marital cohort; wedding blessed in October.',
      sessionsAttended: 8,
      totalSessions: 8,
      status: 'completed'
    }
  ];
}

export const v2SchoolEnrollments = writable<SchoolEnrollment[]>(createSampleSchoolEnrollments());

export function addSchoolEnrollment(
  input: NewSchoolEnrollmentInput,
  today = todayIso()
): SchoolEnrollment {
  const participantName = input.participantName.trim().replace(/\s+/g, ' ');
  const facilitator = input.facilitator.trim().replace(/\s+/g, ' ');
  const cohort = input.cohort.trim().replace(/\s+/g, ' ');
  const focusArea = input.focusArea.trim().replace(/\s+/g, ' ');
  const partnerName = input.partnerName.trim().replace(/\s+/g, ' ');
  const confidentialNotes = input.confidentialNotes.trim();
  const phone = input.phone.trim();

  if (!participantName) {
    throw new Error('Select or add a participant before saving enrollment.');
  }

  if (!validDate(input.enrolledOn) || input.enrolledOn > today) {
    throw new Error('Enter a valid enrollment date that is not in the future.');
  }

  if (!facilitator) {
    throw new Error('Enter the facilitator name for this enrollment.');
  }

  if (!cohort) {
    throw new Error('Enter a cohort name.');
  }

  const record: SchoolEnrollment = {
    cohort,
    confidentialNotes,
    enrolledOn: input.enrolledOn,
    facilitator,
    focusArea: focusArea || 'General',
    id: crypto.randomUUID(),
    participantName,
    partnerName,
    personId: input.personId,
    phone,
    school: input.school,
    sessionsAttended: Math.max(0, input.sessionsAttended),
    status: input.status,
    totalSessions: Math.max(1, input.totalSessions)
  };

  v2SchoolEnrollments.update((current) => [record, ...current]);

  return record;
}

export function updateSchoolEnrollmentStatus(id: string, status: SchoolEnrollmentStatus): void {
  v2SchoolEnrollments.update((current) =>
    current.map((item) => {
      if (item.id !== id) return item;

      return {
        ...item,
        sessionsAttended: status === 'completed' ? item.totalSessions : item.sessionsAttended,
        status
      };
    })
  );
}

export function summarizeSchoolEnrollments(enrollments: SchoolEnrollment[], school: SchoolKind) {
  const scoped = enrollments.filter((item) => item.school === school);

  return {
    completed: scoped.filter((item) => item.status === 'completed').length,
    inProgress: scoped.filter((item) => item.status === 'in-progress').length,
    intake: scoped.filter((item) => item.status === 'intake').length,
    total: scoped.length
  };
}

/** Aggregate operational data without returning participant or pastoral details. */
export function summarizeSchoolCohorts(enrollments: SchoolEnrollment[], school: SchoolKind) {
  const cohorts = new Map<string, SchoolEnrollment[]>();

  for (const enrollment of enrollments) {
    if (enrollment.school !== school) continue;

    const records = cohorts.get(enrollment.cohort) ?? [];

    records.push(enrollment);
    cohorts.set(enrollment.cohort, records);
  }

  return [...cohorts.entries()]
    .map(([cohort, records]) => ({
      cohort,
      ...summarizeSchoolEnrollments(records, school),
      sessionsAttended: records.reduce((total, record) => total + record.sessionsAttended, 0),
      sessionsPlanned: records.reduce((total, record) => total + record.totalSessions, 0),
      sessionsRemaining: records.reduce(
        (total, record) => total + Math.max(0, record.totalSessions - record.sessionsAttended),
        0
      ),
      facilitators: [...new Set(records.map((record) => record.facilitator))]
        .map((name) => {
          const assigned = records.filter((record) => record.facilitator === name);

          return {
            name,
            total: assigned.length,
            active: assigned.filter((record) => record.status !== 'completed').length
          };
        })
        .sort((a, b) => a.name.localeCompare(b.name)),
      focusAreas: [...new Set(records.map((record) => record.focusArea))]
        .map((name) => ({
          name,
          total: records.filter((record) => record.focusArea === name).length
        }))
        .sort((a, b) => a.name.localeCompare(b.name))
    }))
    .sort((a, b) => a.cohort.localeCompare(b.cohort));
}
