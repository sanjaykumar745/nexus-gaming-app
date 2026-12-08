import type { TournamentRegistration } from '../../src/data/nexusData';

export type RegistrationNotificationType =
  | 'registration-confirmation'
  | 'new-registration-admin';

export interface RegistrationNotification {
  eventId: string;
  registrationId: string;
  type: RegistrationNotificationType;
  recipient: string;
  subject: string;
  text: string;
  html: string;
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => {
    const entities: Record<string, string> = {
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;',
    };
    return entities[character];
  });
}

function subjectText(value: string): string {
  return value.replace(/[\r\n]+/g, ' ').slice(0, 120);
}

export function buildRegistrationNotifications(
  registration: TournamentRegistration,
  adminEmail: string
): RegistrationNotification[] {
  const captain = escapeHtml(registration.captainName);
  const captainEmail = escapeHtml(registration.captainEmail);
  const squad = escapeHtml(registration.squadName);
  const tournament = escapeHtml(registration.tournamentName);
  const game = escapeHtml(registration.game);

  return [
    {
      eventId: `registration-confirmation:${registration.id}`,
      registrationId: registration.id,
      type: 'registration-confirmation',
      recipient: registration.captainEmail,
      subject: subjectText(`Registration received: ${registration.tournamentName}`),
      text: `Hi ${registration.captainName},\n\nWe received the ${registration.squadName} registration for ${registration.tournamentName}. Its status is pending admin approval.\n\nNEXUS GAMING`,
      html: `<p>Hi ${captain},</p><p>We received the <strong>${squad}</strong> registration for <strong>${tournament}</strong>.</p><p>Your registration is pending admin approval.</p><p>NEXUS GAMING</p>`,
    },
    {
      eventId: `new-registration-admin:${registration.id}`,
      registrationId: registration.id,
      type: 'new-registration-admin',
      recipient: adminEmail,
      subject: subjectText(`New ${registration.game} registration: ${registration.squadName}`),
      text: `A new tournament registration is pending approval.\n\nTournament: ${registration.tournamentName}\nGame: ${registration.game}\nSquad: ${registration.squadName}\nCaptain: ${registration.captainName}\nCaptain email: ${registration.captainEmail}\nRegistration ID: ${registration.id}`,
      html: `<p>A new tournament registration is pending approval.</p><ul><li>Tournament: ${tournament}</li><li>Game: ${game}</li><li>Squad: ${squad}</li><li>Captain: ${captain}</li><li>Captain email: ${captainEmail}</li><li>Registration ID: ${escapeHtml(registration.id)}</li></ul>`,
    },
  ];
}
