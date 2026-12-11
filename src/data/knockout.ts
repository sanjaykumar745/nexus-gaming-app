import type { TournamentRegistration } from './nexusData';

export type KnockoutStatus = 'draft' | 'confirmed' | 'complete';
export type KnockoutMatchStatus =
  | 'upcoming'
  | 'awaiting_result'
  | 'under_review'
  | 'tie'
  | 'completed'
  | 'bye';
export type KnockoutSubmissionStatus = 'pending' | 'rejected' | 'tie' | 'approved';

export interface KnockoutSquad {
  registrationId: string;
  squadName: string;
  squadTag: string;
}

export interface KnockoutSubmission {
  id: string;
  registrationId: string;
  submittedByUid: string;
  screenshotObject: string;
  contentType: string;
  submittedAt: number;
  status: KnockoutSubmissionStatus;
  decision?: 'approved' | 'rejected' | 'tie';
  decidedByUid?: string;
  decidedAt?: number;
  decisionNote?: string;
}

export interface KnockoutMatch {
  id: string;
  round: number;
  roundName: string;
  position: number;
  participantA: KnockoutSquad | null;
  participantB: KnockoutSquad | null;
  status: KnockoutMatchStatus;
  winner: KnockoutSquad | null;
  nextMatchId: string | null;
  nextSlot: 'participantA' | 'participantB' | null;
  currentSubmissionId: string | null;
  submissions: KnockoutSubmission[];
  tieBreak?: {
    winnerRegistrationId: string;
    decidedByUid: string;
    decidedAt: number;
    note?: string;
  };
}

export interface KnockoutBracket {
  tournamentId: string;
  tournamentName: string;
  status: KnockoutStatus;
  createdAt: number;
  confirmedAt?: number;
  completedAt?: number;
  rounds: Array<{ number: number; name: string; matchIds: string[] }>;
  matches: KnockoutMatch[];
  champion: KnockoutSquad | null;
}

export interface PublicKnockoutBracket extends Omit<KnockoutBracket, 'matches'> {
  matches: Array<Omit<KnockoutMatch, 'submissions'>>;
}

export interface AdminKnockoutBracket extends KnockoutBracket {
  matches: Array<KnockoutMatch & { submissions: KnockoutSubmission[] }>;
}

export type KnockoutRegistration = Pick<
  TournamentRegistration,
  'id' | 'userId' | 'status' | 'tournamentId' | 'squadName' | 'squadTag'
>;
