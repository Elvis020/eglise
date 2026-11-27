import type { JourneyEntry, PersonDetails, PersonKind } from '$lib/domain';

export type NewPersonCommandDetails = {
  name: string;
  kind: PersonKind;
  phone: string;
  neighbourhood: string;
};

export type CreatePersonCommand = {
  type: 'create';
  person: NewPersonCommandDetails;
};

export type ImportPeopleCommand = {
  type: 'import';
  people: NewPersonCommandDetails[];
};

export type UpdatePersonDetailsCommand = {
  type: 'update-details';
  id: string;
  details: PersonDetails;
};

export type RecordJourneyStageCommand = {
  type: 'record-journey-stage';
  id: string;
  entry: JourneyEntry;
};

export type SetMembershipCommand = {
  type: 'set-membership';
  id: string;
  recognised: boolean;
  assimilationCompletedOn?: string;
  recognisedOn?: string;
  evidence?: string;
  correctionNote?: string;
};

export type ArchivePersonCommand = {
  type: 'archive';
  id: string;
  note: string;
};

export type RestorePersonCommand = {
  type: 'restore';
  id: string;
};

export type TransferPersonCommand = {
  type: 'transfer';
  id: string;
  destination: string;
  note: string;
};

export type MergePersonCommand = {
  type: 'merge';
  id: string;
  targetId: string;
  note: string;
};

export type PeopleCommand =
  | CreatePersonCommand
  | ImportPeopleCommand
  | UpdatePersonDetailsCommand
  | RecordJourneyStageCommand
  | SetMembershipCommand
  | ArchivePersonCommand
  | RestorePersonCommand
  | TransferPersonCommand
  | MergePersonCommand;
