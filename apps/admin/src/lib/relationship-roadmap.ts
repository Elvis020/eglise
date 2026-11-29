import { validDate } from '$lib/calendar-period';
import type { AttendanceEvent } from '$lib/attendance';
import type { Person } from '$lib/domain';
import type { StudyClassRegister } from '$lib/study-classes';

export type RelationshipMilestone = {
  completed: boolean;
  date?: string;
};

export type RelationshipRoadmap = {
  visitor: RelationshipMilestone;
  member: RelationshipMilestone;
  bibleStudy: RelationshipMilestone;
};

function earliestDate(dates: Iterable<string>): string | undefined {
  return [...dates].filter(validDate).sort()[0];
}

/**
 * Returns only deliberate relationship endpoints. Browser-generated attendance
 * examples are excluded so demonstration activity is never presented as a
 * person's church history.
 */
export function relationshipRoadmap(
  person: Person,
  attendance: readonly AttendanceEvent[],
  studyRegister: StudyClassRegister
): RelationshipRoadmap {
  const visitorJourneyDates = person.journey
    .filter((entry) => entry.stage === 'visitor' || entry.stage === 'first-timer')
    .map((entry) => entry.recordedOn);
  const identifiedAttendanceDates = attendance
    .filter((event) => !event.sampleSource && event.attendeeIds.includes(person.id))
    .map((event) => event.date);
  const visitorDate = earliestDate([...visitorJourneyDates, ...identifiedAttendanceDates]);

  const bibleStudyDate = earliestDate(
    studyRegister.classes
      .filter((studyClass) => studyClass.level === 3)
      .flatMap((studyClass) =>
        studyClass.members
          .filter((member) => member.personId === person.id && member.status === 'graduated')
          .flatMap((member) =>
            member.decisions
              .filter((decision) => decision.decision === 'graduate' && decision.source.level === 3)
              .map((decision) => decision.recordedOn)
          )
      )
  );

  return {
    visitor: { completed: Boolean(visitorDate), date: visitorDate },
    member: {
      completed: person.membership.recognised,
      date:
        person.membership.recognised && validDate(person.membership.recognisedOn)
          ? person.membership.recognisedOn
          : undefined
    },
    bibleStudy: { completed: Boolean(bibleStudyDate), date: bibleStudyDate }
  };
}
