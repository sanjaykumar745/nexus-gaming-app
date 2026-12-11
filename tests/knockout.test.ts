import assert from 'node:assert/strict';
import test from 'node:test';
import type { KnockoutBracket, KnockoutRegistration } from '../src/data/knockout';
import {
  applyKnockoutDecision,
  buildKnockoutBracket,
  handleKnockoutAction,
  type KnockoutDependencies,
  type KnockoutEnvironment,
} from '../functions/_lib/knockout';

const tournamentId = 'test-cup';
const environment: KnockoutEnvironment = {
  FIREBASE_PROJECT_ID: 'test-project',
  FIREBASE_DATABASE_URL: 'https://test-project-default-rtdb.asia-southeast1.firebasedatabase.app',
  FIREBASE_ADMIN_UID: 'admin-uid',
  FIREBASE_STORAGE_BUCKET: 'test-project.firebasestorage.app',
};

function registrations(count: number): KnockoutRegistration[] {
  return Array.from({ length: count }, (_, index) => ({
    id: `reg-${index + 1}`,
    userId: `captain-${index + 1}`,
    status: 'approved',
    tournamentId,
    squadName: `Squad ${index + 1}`,
    squadTag: `S${index + 1}`,
  }));
}

function bracketWithPendingResult(): {
  bracket: KnockoutBracket;
  matchId: string;
  submissionId: string;
} {
  const bracket = buildKnockoutBracket(tournamentId, 'Test Cup', registrations(4), 100, () => 0);
  bracket.status = 'confirmed';
  const match = bracket.matches.find(({ round }) => round === 1)!;
  const submissionId = 'submission-00000001';
  match.status = 'under_review';
  match.currentSubmissionId = submissionId;
  match.submissions.push({
    id: submissionId,
    registrationId: match.participantA!.registrationId,
    submittedByUid: `captain-${match.participantA!.registrationId.slice(4)}`,
    screenshotObject: `tournament-results/${tournamentId}/${match.id}/${submissionId}.png`,
    contentType: 'image/png',
    submittedAt: 200,
    status: 'pending',
  });
  return { bracket, matchId: match.id, submissionId };
}

function decision(
  bracket: KnockoutBracket,
  matchId: string,
  submissionId: string,
  action: string,
  winnerRegistrationId?: string
) {
  return applyKnockoutDecision(
    bracket,
    {
      matchId,
      submissionId,
      decision: action,
      ...(winnerRegistrationId ? { winnerRegistrationId } : {}),
    },
    { uid: 'admin-uid' },
    300
  );
}

test('15 approved squads create one bye and a complete random single-elimination bracket', () => {
  const entries = registrations(15);
  entries.push(
    {
      id: 'pending-registration',
      userId: 'pending-captain',
      status: 'pending',
      tournamentId,
      squadName: 'Pending Squad',
      squadTag: 'PEND',
    },
    {
      id: 'rejected-registration',
      userId: 'rejected-captain',
      status: 'rejected',
      tournamentId,
      squadName: 'Rejected Squad',
      squadTag: 'NOPE',
    }
  );
  const bracket = buildKnockoutBracket(tournamentId, 'Test Cup', entries, 100, () => 0);
  const firstRound = bracket.matches.filter((match) => match.round === 1);
  const byes = firstRound.filter((match) => match.status === 'bye');
  const participants = firstRound.flatMap((match) =>
    [match.participantA, match.participantB].filter((squad) => squad !== null)
  );

  assert.equal(firstRound.length, 8);
  assert.equal(bracket.matches.length, 15);
  assert.equal(byes.length, 1);
  assert.equal(participants.length, 15);
  assert.equal(new Set(participants.map((squad) => squad.registrationId)).size, 15);
  assert.equal(byes[0].winner?.registrationId, (byes[0].participantA ?? byes[0].participantB)?.registrationId);
  assert.equal(
    bracket.matches.find((match) => match.id === byes[0].nextMatchId)?.[byes[0].nextSlot!]
      ?.registrationId,
    byes[0].winner?.registrationId
  );
});

test('duplicate approved registrations for one captain are rejected', () => {
  const entries = registrations(2);
  entries[1].userId = entries[0].userId;
  assert.throws(
    () => buildKnockoutBracket(tournamentId, 'Test Cup', entries, 100, () => 0),
    /Duplicate approved squad registrations/
  );
});

test('duplicate approved squad names are rejected case-insensitively', () => {
  const entries = registrations(2);
  entries[1].squadName = `  ${entries[0].squadName.toUpperCase()}  `;
  assert.throws(
    () => buildKnockoutBracket(tournamentId, 'Test Cup', entries, 100, () => 0),
    /Duplicate approved squad registrations/
  );
});

test('power-of-two fields and other squad counts produce correctly sized brackets', () => {
  for (const count of [4, 6, 8, 16]) {
    const bracket = buildKnockoutBracket(
      tournamentId,
      'Test Cup',
      registrations(count),
      100,
      () => 0
    );
    const bracketSize = 2 ** Math.ceil(Math.log2(count));
    const firstRound = bracket.matches.filter((match) => match.round === 1);
    assert.equal(firstRound.length, bracketSize / 2);
    assert.equal(
      firstRound.filter((match) => match.status === 'bye').length,
      bracketSize - count
    );
  }
});

test('approved result advances its winner exactly once into the next match', () => {
  const { bracket, matchId, submissionId } = bracketWithPendingResult();
  const match = bracket.matches.find((item) => item.id === matchId)!;
  const nextMatch = bracket.matches.find((item) => item.id === match.nextMatchId)!;
  const winningSquad = match.participantB!;

  const first = decision(bracket, matchId, submissionId, 'approve', winningSquad.registrationId);
  const advanced = nextMatch[match.nextSlot!];
  const retry = decision(bracket, matchId, submissionId, 'approve', winningSquad.registrationId);

  assert.equal(first.changed, true);
  assert.equal(advanced?.registrationId, winningSquad.registrationId);
  assert.equal(retry.changed, false);
  assert.equal(nextMatch[match.nextSlot!]?.registrationId, winningSquad.registrationId);
});

test('rejected results never advance; ties wait for replay or an admin tie-break', () => {
  const rejected = bracketWithPendingResult();
  const rejectedMatch = rejected.bracket.matches.find((item) => item.id === rejected.matchId)!;
  const rejectedNext = rejected.bracket.matches.find((item) => item.id === rejectedMatch.nextMatchId)!;
  const rejectedResult = decision(
    rejected.bracket,
    rejected.matchId,
    rejected.submissionId,
    'reject'
  );
  assert.equal(rejectedResult.response.status, 'rejected');
  assert.equal(rejectedMatch.status, 'awaiting_result');
  assert.equal(rejectedMatch.winner, null);
  assert.equal(rejectedNext[rejectedMatch.nextSlot!], null);

  const tied = bracketWithPendingResult();
  const tiedMatch = tied.bracket.matches.find((item) => item.id === tied.matchId)!;
  const tiedWinner = tiedMatch.participantA!;
  const tieResult = decision(tied.bracket, tied.matchId, tied.submissionId, 'tie');
  assert.equal(tieResult.response.status, 'tie');
  assert.equal(tiedMatch.status, 'tie');
  assert.equal(tiedMatch.winner === null, true);

  const tieBreak = decision(
    tied.bracket,
    tied.matchId,
    tied.submissionId,
    'tie-break',
    tiedWinner.registrationId
  );
  assert.equal(tieBreak.response.status, 'completed');
  assert.equal(tiedMatch.winner?.registrationId, tiedWinner.registrationId);
  assert.equal(
    tied.bracket.matches.find((item) => item.id === tiedMatch.nextMatchId)?.[
      tiedMatch.nextSlot!
    ]?.registrationId,
    tiedWinner.registrationId
  );
});

test('final approval records the champion and completes the bracket', () => {
  const bracket = buildKnockoutBracket(tournamentId, 'Test Cup', registrations(2), 100, () => 0);
  bracket.status = 'confirmed';
  const final = bracket.matches[0];
  const winner = final.participantB!;
  const submissionId = 'final-submission-0001';
  final.status = 'under_review';
  final.currentSubmissionId = submissionId;
  final.submissions.push({
    id: submissionId,
    registrationId: winner.registrationId,
    submittedByUid: 'captain',
    screenshotObject: 'private/final.png',
    contentType: 'image/png',
    submittedAt: 200,
    status: 'pending',
  });

  decision(bracket, final.id, submissionId, 'approve', winner.registrationId);

  assert.equal(bracket.status, 'complete');
  assert.equal(bracket.champion?.registrationId, winner.registrationId);
  assert.equal(bracket.completedAt, 300);
});

test('non-admin users are rejected before privileged database access', async () => {
  let serviceTokenRequested = false;
  const dependencies: KnockoutDependencies = {
    verifyToken: async (token) => ({ uid: token }),
    getServiceToken: async () => {
      serviceTokenRequested = true;
      return 'service-token';
    },
  };
  const response = await handleKnockoutAction(
    new Request('https://example.test/api/knockout/test-cup', {
      method: 'POST',
      headers: { Authorization: 'Bearer player-uid', 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'generate' }),
    }),
    environment,
    tournamentId,
    dependencies
  );

  assert.equal(response.status, 403);
  assert.equal(serviceTokenRequested, false);
});

test('only a participating registration captain can submit match evidence', async () => {
  const bracket = buildKnockoutBracket(tournamentId, 'Test Cup', registrations(4), 100, () => 0);
  bracket.status = 'confirmed';
  const match = bracket.matches.find(({ round }) => round === 1)!;
  const captainRegistrationId = match.participantA!.registrationId;
  const captainUid = `captain-${captainRegistrationId.slice(4)}`;
  let storedBracket = bracket;
  let screenshotUploads = 0;
  const fetcher: typeof fetch = async (input, init) => {
    const url = new URL(String(input));
    if (url.hostname === 'storage.googleapis.com') {
      screenshotUploads += 1;
      return new Response('{}', { status: 200 });
    }
    if (url.pathname.endsWith(`/registrations/${captainRegistrationId}.json`)) {
      return Response.json({
        ...registrations(4).find(({ id }) => id === captainRegistrationId),
        userId: captainUid,
      });
    }
    if (url.pathname.endsWith(`/knockoutTournaments/${tournamentId}.json`)) {
      if (init?.method === 'PUT') {
        storedBracket = JSON.parse(String(init.body)) as KnockoutBracket;
        return Response.json(storedBracket);
      }
      return Response.json(storedBracket, { headers: { ETag: '"bracket-etag"' } });
    }
    return new Response('Not found', { status: 404 });
  };
  const dependencies: KnockoutDependencies = {
    fetcher,
    getServiceToken: async () => 'service-token',
    verifyToken: async (token) => ({ uid: token }),
    now: () => 500,
  };
  const screenshot = new Uint8Array([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
  ]);
  const submit = (
    uid: string,
    body: Uint8Array | null = screenshot,
    contentType = 'image/png'
  ) => {
    const requestBody = body ? new ArrayBuffer(body.byteLength) : undefined;
    if (body && requestBody) new Uint8Array(requestBody).set(body);
    return handleKnockoutAction(
      new Request('https://example.test/api/knockout/test-cup', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${uid}`,
          'Content-Type': contentType,
          'X-Knockout-Action': 'submit',
          'X-Match-Id': match.id,
          'X-Registration-Id': captainRegistrationId,
          'X-Submission-Id': 'captain-submit-0000001',
        },
        ...(requestBody ? { body: requestBody } : {}),
      }),
      environment,
      tournamentId,
      dependencies
    );
  };

  const unauthorized = await submit('another-player');
  assert.equal(unauthorized.status, 403);
  assert.equal(screenshotUploads, 0);

  const invalidImage = await submit(captainUid, new Uint8Array([0]));
  assert.equal(invalidImage.status, 400);
  const missingImage = await submit(captainUid, null);
  assert.equal(missingImage.status, 400);
  assert.equal(screenshotUploads, 0);

  const accepted = await submit(captainUid);
  assert.equal(accepted.status, 201);
  assert.equal(screenshotUploads, 1);
  const submittedMatch = storedBracket.matches.find(({ id }) => id === match.id)!;
  assert.equal(submittedMatch.status, 'under_review');
  assert.equal(submittedMatch.submissions[0].submittedByUid, captainUid);

  const retry = await submit(captainUid);
  assert.equal(retry.status, 201);
  assert.equal(screenshotUploads, 1);
  assert.equal(submittedMatch.submissions.length, 1);
});
