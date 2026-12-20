// Local iCalendar export. UTC instants keep the Taipei appointment correct on travel.
const instant = date => date.toISOString().replace(/[-:]|\.\d{3}/g, '');
const escapeText = value => value.replace(/\\/g, '\\\\').replace(/\r\n|\n|\r/g, '\\n').replace(/[,;]/g, '\\$&');
function fold(line) {
  const encoder = new TextEncoder();
  let result = '', length = 0;
  for (const ch of line) {
    const size = encoder.encode(ch).length;
    if (length + size > 75) {
      result += '\r\n ';
      length = 1;
    }
    result += ch;
    length += size;
  }
  return result;
}

export function calendarText(e, title) {
  const at = min => instant(new Date(Date.parse(e.date + 'T00:00:00+08:00') + min * 60000));
  const summary = escapeText(title + ' · ' + e.stylist + ' · B' + e.id);
  return [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Bloom Hair Studio//Appointments//EN', 'CALSCALE:GREGORIAN',
    'BEGIN:VEVENT', 'UID:' + (e.calendarId || 'demo-B' + e.id) + '@bloom.invalid', 'SEQUENCE:' + e.revision,
    'DTSTAMP:' + instant(new Date()), 'DTSTART:' + at(e.start), 'DTEND:' + at(e.end),
    'SUMMARY:' + summary, 'LOCATION:Bloom Hair Studio', 'STATUS:CONFIRMED',
    'BEGIN:VALARM', 'ACTION:DISPLAY', 'TRIGGER:-PT1H', 'DESCRIPTION:' + summary,
    'END:VALARM', 'END:VEVENT', 'END:VCALENDAR', '',
  ].map(fold).join('\r\n');
}

export function downloadCalendar(e, title) {
  const file = new Blob([calendarText(e, title)], { type:'text/calendar;charset=utf-8' });
  const anchor = document.createElement('a');
  anchor.href = URL.createObjectURL(file);
  anchor.download = 'Bloom-B' + e.id + '.ics';
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(anchor.href), 30000);
}
