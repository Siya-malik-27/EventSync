const moneyFormatters = new Map<string, Intl.NumberFormat>();

export function formatMoney(minor: number, currency = 'INR'): string {
  let formatter = moneyFormatters.get(currency);

  if (!formatter) {
    formatter = new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency,
      maximumFractionDigits: 0,
    });
    moneyFormatters.set(currency, formatter);
  }

  return formatter.format(minor / 100);
}

export function formatVenueLine(
  venueName: string,
  address: string | null,
  city: string,
): string {
  const parts = [venueName];

  if (address) parts.push(address);
  if (!address || !address.toLowerCase().includes(city.toLowerCase())) parts.push(city);

  return parts.join(', ');
}

export function formatEventDate(iso: string, timeZone = 'Asia/Kolkata'): string {
  return new Intl.DateTimeFormat('en-IN', {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
    timeZone,
  }).format(new Date(iso));
}

export function formatEventDateLong(iso: string, timeZone = 'Asia/Kolkata'): string {
  return new Intl.DateTimeFormat('en-IN', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    timeZone,
  }).format(new Date(iso));
}

export function formatEventDay(iso: string, timeZone = 'Asia/Kolkata'): {
  day: string;
  month: string;
} {
  const date = new Date(iso);

  return {
    day: new Intl.DateTimeFormat('en-IN', { day: '2-digit', timeZone }).format(date),
    month: new Intl.DateTimeFormat('en-IN', { month: 'short', timeZone })
      .format(date)
      .toUpperCase(),
  };
}

export function formatUpdatedAt(iso: string): string {
  return new Intl.DateTimeFormat('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(new Date(iso));
}

export function formatDateTime(iso: string, timeZone = 'Asia/Kolkata'): string {
  return new Intl.DateTimeFormat('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    timeZone,
  }).format(new Date(iso));
}

export function toDatetimeLocal(value: string | Date | null | undefined): string {
  if (!value) return '';
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return '';

  const pad = (part: number) => String(part).padStart(2, '0');

  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(
    date.getHours(),
  )}:${pad(date.getMinutes())}`;
}

export function defaultStartLocal(): string {
  const date = new Date();
  date.setDate(date.getDate() + 7);
  date.setHours(19, 30, 0, 0);
  return toDatetimeLocal(date);
}
