export function getAccraTimeInfo() {
  const now = new Date();

  // 12-hour format with AM/PM for Accra, Ghana (GMT/UTC)
  const timeFormatter = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Africa/Accra',
    hour: 'numeric',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  });

  const dateFormatter = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Africa/Accra',
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

  const hourFormatter = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Africa/Accra',
    hour: 'numeric',
    hour12: false,
  });

  const hour = parseInt(hourFormatter.format(now), 10);
  let greeting = 'Good evening';
  if (hour >= 5 && hour < 12) greeting = 'Good morning';
  else if (hour >= 12 && hour < 17) greeting = 'Good afternoon';

  return {
    timeString: timeFormatter.format(now),
    dateString: dateFormatter.format(now),
    greeting,
    timeZone: 'Accra (GMT)',
  };
}
