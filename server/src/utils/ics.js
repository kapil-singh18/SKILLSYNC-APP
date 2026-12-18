function formatIcsUtcDate(date) {
  const dt = new Date(date);
  const pad = (n) => String(n).padStart(2, '0');
  return (
    String(dt.getUTCFullYear()) +
    pad(dt.getUTCMonth() + 1) +
    pad(dt.getUTCDate()) +
    'T' +
    pad(dt.getUTCHours()) +
    pad(dt.getUTCMinutes()) +
    pad(dt.getUTCSeconds()) +
    'Z'
  );
}

/**
 * Escapes text per RFC 5545 Section 3.3.11:
 * backslash -> \\, semicolon -> \;, comma -> \,, newlines -> \n
 */
export function escapeIcsText(value) {
  return String(value ?? '')
    .replace(/\r\n?/g, '\n')
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\n/g, '\\n');
}

/**
 * Folds an iCalendar content line cleanly at 75 octets using CRLF + single space
 * (RFC 5545 Section 3.1), avoiding breaking multi-byte UTF-8 characters.
 */
function foldIcsLine(line) {
  const bytes = Buffer.from(line, 'utf8');
  if (bytes.length <= 75) return line;

  const parts = [];
  let current = '';
  let maxOctets = 75;

  for (const ch of line) {
    const next = current + ch;
    if (Buffer.byteLength(next, 'utf8') > maxOctets) {
      parts.push(current);
      current = ` ${ch}`;
      maxOctets = 75;
    } else {
      current = next;
    }
  }
  if (current) parts.push(current);
  return parts.join('\r\n');
}

export function buildSessionIcs({
  session,
  mentorName = 'Mentor',
  learnerName = 'Learner',
  now = new Date(),
}) {
  const sessionId = session._id?.toString() || session.id;
  const uid = `session-${sessionId}@skillsync.app`;

  const descriptionParts = [];
  if (session.meetingLink) {
    descriptionParts.push(`Meeting link: ${session.meetingLink}`);
  }
  descriptionParts.push(`Mentor: ${mentorName}`);
  descriptionParts.push(`Learner: ${learnerName}`);
  if (session.agenda) {
    descriptionParts.push(`Agenda: ${session.agenda}`);
  }

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//SkillSync//Mentoring Sessions//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${uid}`,
    `DTSTAMP:${formatIcsUtcDate(now)}`,
    `DTSTART:${formatIcsUtcDate(session.startsAt)}`,
    `DTEND:${formatIcsUtcDate(session.endsAt)}`,
    `SUMMARY:${escapeIcsText(session.topic)}`,
    `DESCRIPTION:${escapeIcsText(descriptionParts.join('\n'))}`,
  ];

  if (session.meetingLink) {
    lines.push(`LOCATION:${escapeIcsText(session.meetingLink)}`);
  }

  lines.push('STATUS:CONFIRMED', 'END:VEVENT', 'END:VCALENDAR');

  return `${lines.map(foldIcsLine).join('\r\n')}\r\n`;
}
