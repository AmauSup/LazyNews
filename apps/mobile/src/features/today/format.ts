const timeFormat = new Intl.DateTimeFormat('fr-FR', { hour: '2-digit', minute: '2-digit' });

/** Heure de publication (« 09:45 ») ; reçoit une vraie Date grâce au codec du schéma partagé. */
export function formatTime(date: Date): string {
  return timeFormat.format(date);
}
