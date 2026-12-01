/**
 * Create-only production seed for EventSync.
 *
 * This script never updates or deletes existing users, events, sections, or
 * seats. It is safe to run more than once: records are matched by account
 * email, event ID, and event title, and anything that already exists is left
 * untouched.
 *
 * Required environment:
 *   SEED_TARGET=production
 *   SEED_CONFIRM=eventsync-production-seed
 *   PROD_DATABASE_URL=postgresql://...
 *
 * Optional environment:
 *   SEED_ENV_FILE=/absolute/path/outside/repo.env
 *     Loads seed-only variables from this file instead of server/.env.
 *   SEED_ADMIN_EMAIL, SEED_ORGANIZER_ANANYA_EMAIL,
 *   SEED_ORGANIZER_KABIR_EMAIL, SEED_ORGANIZER_ISHITA_EMAIL
 *   SEED_ADMIN_PASSWORD, SEED_ORGANIZER_ANANYA_PASSWORD,
 *   SEED_ORGANIZER_KABIR_PASSWORD, SEED_ORGANIZER_ISHITA_PASSWORD
 *     Optional overrides. Missing passwords are generated and written to a
 *     local credentials file outside the repository.
 *   SEED_CREDENTIALS_FILE=/absolute/path/outside/repo.json
 *   BCRYPT_ROUNDS=12
 *   SEED_ALLOW_LOCAL=true
 *     Test-only escape hatch for a disposable local database. It is ignored
 *     when NODE_ENV=production.
 */
import { randomBytes } from 'node:crypto';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import bcrypt from 'bcryptjs';
import { Prisma, PrismaClient, type Role } from '@prisma/client';
import { eventCategories, type EventCategory } from '@eventsync/shared';
import { config as loadEnvFile } from 'dotenv';

const CONFIRMATION = 'eventsync-production-seed';
const REPOSITORY_ROOT = fileURLToPath(new URL('../..', import.meta.url));
const DEFAULT_CREDENTIALS_DIR = path.join(tmpdir(), 'opencode');
const MAX_SEATS_PER_EVENT = 1_000;

type AccountKey = 'admin' | 'ananya' | 'kabir' | 'ishita';

type AccountSeed = {
  key: AccountKey;
  name: string;
  defaultEmail: string;
  emailEnv: string;
  passwordEnv: string;
  role: Extract<Role, 'ADMIN' | 'ORGANIZER'>;
};

type SectionSeed = {
  name: string;
  priceMinor: number;
  rowCount: number;
  seatsPerRow: number;
  sortOrder: number;
};

type EventSeed = {
  id: string;
  organizerKey: Exclude<AccountKey, 'admin'>;
  title: string;
  description: string;
  category: EventCategory;
  venueName: string;
  address: string;
  city: string;
  imageUrl: string;
  daysFromNow: number;
  utcHour: number;
  utcMinute: number;
  durationHours: number;
  maxSeatsPerOrder: number;
  sections: SectionSeed[];
};

type ExistingAccount = {
  id: string;
  name: string;
  email: string;
  role: Role;
};

type AccountPlan = {
  seed: AccountSeed;
  email: string;
  existing: ExistingAccount | null;
  password: string | null;
  generatedPassword: boolean;
};

type CreatedAccount = ExistingAccount & {
  password: string | null;
  generatedPassword: boolean;
};

type EventResult =
  | { status: 'created'; seed: EventSeed; startsAt: Date; seats: number }
  | { status: 'skipped'; seed: EventSeed; reason: string };

type SeedConfig = {
  databaseUrl: string;
  databaseLabel: string;
  bcryptRounds: number;
  credentialsFile: string;
  envFile: string | null;
};

const secretsToRedact: string[] = [];

const seedAccounts: AccountSeed[] = [
  {
    key: 'admin',
    name: 'Devika Nair',
    defaultEmail: 'admin@eventsync.dev',
    emailEnv: 'SEED_ADMIN_EMAIL',
    passwordEnv: 'SEED_ADMIN_PASSWORD',
    role: 'ADMIN',
  },
  {
    key: 'ananya',
    name: 'Ananya Rao',
    defaultEmail: 'organizer.ananya@eventsync.dev',
    emailEnv: 'SEED_ORGANIZER_ANANYA_EMAIL',
    passwordEnv: 'SEED_ORGANIZER_ANANYA_PASSWORD',
    role: 'ORGANIZER',
  },
  {
    key: 'kabir',
    name: 'Kabir Sheikh',
    defaultEmail: 'organizer.kabir@eventsync.dev',
    emailEnv: 'SEED_ORGANIZER_KABIR_EMAIL',
    passwordEnv: 'SEED_ORGANIZER_KABIR_PASSWORD',
    role: 'ORGANIZER',
  },
  {
    key: 'ishita',
    name: 'Ishita Menon',
    defaultEmail: 'organizer.ishita@eventsync.dev',
    emailEnv: 'SEED_ORGANIZER_ISHITA_EMAIL',
    passwordEnv: 'SEED_ORGANIZER_ISHITA_PASSWORD',
    role: 'ORGANIZER',
  },
];

const unsplash = (id: string) =>
  `https://images.unsplash.com/${id}?auto=format&fit=crop&w=1600&q=85`;

const seedEvents: EventSeed[] = [
  {
    id: 'e7e17a11-0001-4a01-9b01-000000000001',
    organizerKey: 'ananya',
    title: 'Midnight Frequencies',
    description:
      'A late-night live set built around warm synths, patient grooves, and a room that knows how to listen. Two acts, no support slots, and a sound system tuned for the front row as much as the back.',
    category: 'Live Music',
    venueName: 'The Humming Tree',
    address: 'Indiranagar, Bengaluru',
    city: 'Bengaluru',
    imageUrl: unsplash('photo-1501386761578-eac5c94b800a'),
    daysFromNow: 5,
    utcHour: 14,
    utcMinute: 0,
    durationHours: 3,
    maxSeatsPerOrder: 4,
    sections: [
      { name: 'Floor', priceMinor: 125_000, rowCount: 8, seatsPerRow: 12, sortOrder: 0 },
      { name: 'Balcony', priceMinor: 85_000, rowCount: 4, seatsPerRow: 10, sortOrder: 1 },
    ],
  },
  {
    id: 'e7e17a11-0002-4a01-9b01-000000000002',
    organizerKey: 'kabir',
    title: 'Laugh Track Live',
    description:
      'Four comics, one microphone, and a room small enough that the punchlines land before the drink does. An evening of new material, crowded cuts, and the kind of laughter that leaves your face tired.',
    category: 'Comedy',
    venueName: 'The Comedy Store',
    address: 'Lower Parel, Mumbai',
    city: 'Mumbai',
    imageUrl: unsplash('photo-1585699324551-f6c309eedeca'),
    daysFromNow: 8,
    utcHour: 14,
    utcMinute: 30,
    durationHours: 2,
    maxSeatsPerOrder: 6,
    sections: [
      { name: 'General', priceMinor: 49_900, rowCount: 5, seatsPerRow: 10, sortOrder: 0 },
      { name: 'Front Row', priceMinor: 89_900, rowCount: 2, seatsPerRow: 10, sortOrder: 1 },
    ],
  },
  {
    id: 'e7e17a11-0003-4a01-9b01-000000000003',
    organizerKey: 'ishita',
    title: 'Clay & Conversation',
    description:
      'A slow morning at the wheel with a working ceramicist, good filter coffee, and no pressure to make something perfect. Clay, tools, firing, and a small group that leaves with a piece of their own.',
    category: 'Workshops',
    venueName: 'Paper Boat Studio',
    address: 'Jayanagar, Bengaluru',
    city: 'Bengaluru',
    imageUrl: unsplash('photo-1565193566173-7a0ee3dbe261'),
    daysFromNow: 11,
    utcHour: 5,
    utcMinute: 30,
    durationHours: 3,
    maxSeatsPerOrder: 2,
    sections: [
      { name: 'Studio Seat', priceMinor: 180_000, rowCount: 3, seatsPerRow: 6, sortOrder: 0 },
    ],
  },
  {
    id: 'e7e17a11-0004-4a01-9b01-000000000004',
    organizerKey: 'ananya',
    title: 'The Last Monsoon',
    description:
      'A new play about a family waiting out the rain in a house that is already leaking. Staged in the round, performed without an interval, and followed by a short conversation with the cast.',
    category: 'Theatre',
    venueName: 'Kamani Auditorium',
    address: 'Mandi House, New Delhi',
    city: 'Delhi',
    imageUrl: unsplash('photo-1507924538820-ede94a04019d'),
    daysFromNow: 14,
    utcHour: 13,
    utcMinute: 0,
    durationHours: 2,
    maxSeatsPerOrder: 4,
    sections: [
      { name: 'Stalls', priceMinor: 75_000, rowCount: 6, seatsPerRow: 10, sortOrder: 0 },
      { name: 'Balcony', priceMinor: 45_000, rowCount: 4, seatsPerRow: 12, sortOrder: 1 },
    ],
  },
  {
    id: 'e7e17a11-0005-4a01-9b01-000000000005',
    organizerKey: 'kabir',
    title: 'Neon Bazaar',
    description:
      'A sunset-to-midnight festival across two stages: leftfield electronic, live percussion, food stalls, and a small night market. Day passes include all stages; the VIP deck adds a seated bar and fast entry.',
    category: 'Festivals',
    venueName: 'Vagator Grounds',
    address: 'Vagator, North Goa',
    city: 'Goa',
    imageUrl: unsplash('photo-1533174072545-7a4b6ad7a6c3'),
    daysFromNow: 18,
    utcHour: 10,
    utcMinute: 30,
    durationHours: 8,
    maxSeatsPerOrder: 6,
    sections: [
      { name: 'Day Pass', priceMinor: 250_000, rowCount: 10, seatsPerRow: 10, sortOrder: 0 },
      { name: 'VIP Deck', priceMinor: 500_000, rowCount: 3, seatsPerRow: 8, sortOrder: 1 },
    ],
  },
  {
    id: 'e7e17a11-0006-4a01-9b01-000000000006',
    organizerKey: 'ishita',
    title: 'Sunday Soul Service',
    description:
      'A listening room for records that deserve the whole side. Bring nothing, sit close, and let the host walk through the stories behind the selections. Coffee and quiet conversation after.',
    category: 'Community',
    venueName: 'TIFA Working Studios',
    address: 'Camp, Pune',
    city: 'Pune',
    imageUrl: unsplash('photo-1517245386807-bb43f82c33c4'),
    daysFromNow: 21,
    utcHour: 5,
    utcMinute: 0,
    durationHours: 2,
    maxSeatsPerOrder: 2,
    sections: [
      { name: 'Listening Room', priceMinor: 60_000, rowCount: 4, seatsPerRow: 8, sortOrder: 0 },
    ],
  },
  {
    id: 'e7e17a11-0007-4a01-9b01-000000000007',
    organizerKey: 'kabir',
    title: 'After Hours: Warehouse',
    description:
      'A stripped-back late room with two residents and one guest. No phones on the floor, no first act, no rush. Doors at eleven, close when the room tells us to.',
    category: 'Late Night',
    venueName: 'antiSOCIAL',
    address: 'Lower Parel, Mumbai',
    city: 'Mumbai',
    imageUrl: unsplash('photo-1566737236500-c8ac43014a67'),
    daysFromNow: 25,
    utcHour: 17,
    utcMinute: 30,
    durationHours: 5,
    maxSeatsPerOrder: 4,
    sections: [
      { name: 'Standing Floor', priceMinor: 110_000, rowCount: 6, seatsPerRow: 10, sortOrder: 0 },
      { name: 'Mezzanine', priceMinor: 150_000, rowCount: 2, seatsPerRow: 8, sortOrder: 1 },
    ],
  },
  {
    id: 'e7e17a11-0008-4a01-9b01-000000000008',
    organizerKey: 'ananya',
    title: 'Open Mic for the Unguarded',
    description:
      'A first-timers-friendly open mic with a host who actually watches the set. Eight minutes each, a warm room, and a bar that keeps the noise down when someone is finding the joke.',
    category: 'Comedy',
    venueName: 'The Moonshine Project',
    address: 'Jubilee Hills, Hyderabad',
    city: 'Hyderabad',
    imageUrl: unsplash('photo-1516280440614-37939bbacd81'),
    daysFromNow: 28,
    utcHour: 13,
    utcMinute: 30,
    durationHours: 2,
    maxSeatsPerOrder: 4,
    sections: [{ name: 'General', priceMinor: 35_000, rowCount: 5, seatsPerRow: 8, sortOrder: 0 }],
  },
  {
    id: 'e7e17a11-0009-4a01-9b01-000000000009',
    organizerKey: 'ananya',
    title: 'Rooftop Brass & Bourbon',
    description:
      'A six-piece brass band, a rooftop at golden hour, and a short cocktail list built for the set break. An easy Friday with room to dance and a view over the city.',
    category: 'Live Music',
    venueName: 'The Terrace at Hudson',
    address: 'Indiranagar, Bengaluru',
    city: 'Bengaluru',
    imageUrl: unsplash('photo-1492684223066-81342ee5ff30'),
    daysFromNow: 32,
    utcHour: 14,
    utcMinute: 30,
    durationHours: 3,
    maxSeatsPerOrder: 4,
    sections: [
      { name: 'Rooftop', priceMinor: 140_000, rowCount: 6, seatsPerRow: 8, sortOrder: 0 },
      { name: 'Terrace', priceMinor: 190_000, rowCount: 3, seatsPerRow: 6, sortOrder: 1 },
    ],
  },
  {
    id: 'e7e17a11-0010-4a01-9b01-000000000010',
    organizerKey: 'ishita',
    title: 'Monsoon Letters',
    description:
      'An intimate new work assembled from letters, voicemails, and the things people only say when the trains are delayed. Two actors, a bare stage, and a monsoon of sound design.',
    category: 'Theatre',
    venueName: 'Prithvi Theatre',
    address: 'Juhu, Mumbai',
    city: 'Mumbai',
    imageUrl: unsplash('photo-1503095396549-807759245b35'),
    daysFromNow: 36,
    utcHour: 13,
    utcMinute: 30,
    durationHours: 2,
    maxSeatsPerOrder: 4,
    sections: [
      { name: 'Stalls', priceMinor: 65_000, rowCount: 5, seatsPerRow: 10, sortOrder: 0 },
      { name: 'Balcony', priceMinor: 40_000, rowCount: 3, seatsPerRow: 10, sortOrder: 1 },
    ],
  },
  {
    id: 'e7e17a11-0011-4a01-9b01-000000000011',
    organizerKey: 'kabir',
    title: 'Film Photography Walk',
    description:
      'A slow walk through the old city with a working photographer, a roll of 35mm film, and no screens. Learn to read light, frame a street, and finish with a contact-sheet review over chai.',
    category: 'Workshops',
    venueName: 'The Pink City Photo Lab',
    address: 'Bani Park, Jaipur',
    city: 'Jaipur',
    imageUrl: unsplash('photo-1517457373958-b7bdd4587205'),
    daysFromNow: 40,
    utcHour: 4,
    utcMinute: 0,
    durationHours: 4,
    maxSeatsPerOrder: 2,
    sections: [
      { name: 'Walk Pass', priceMinor: 120_000, rowCount: 4, seatsPerRow: 8, sortOrder: 0 },
    ],
  },
  {
    id: 'e7e17a11-0012-4a01-9b01-000000000012',
    organizerKey: 'ishita',
    title: 'Winter Lit & Sound',
    description:
      'An afternoon-to-evening gathering for readers and listeners: small-press books, a poetry set, and a live ambient score as the lights come on. Blankets, filter coffee, and a courtyard that stays open late.',
    category: 'Festivals',
    venueName: 'The Folly at Amethyst',
    address: 'Whites Road, Royapettah, Chennai',
    city: 'Chennai',
    imageUrl: unsplash('photo-1506157786151-b8491531f063'),
    daysFromNow: 45,
    utcHour: 11,
    utcMinute: 30,
    durationHours: 6,
    maxSeatsPerOrder: 6,
    sections: [
      { name: 'Lawn', priceMinor: 100_000, rowCount: 7, seatsPerRow: 10, sortOrder: 0 },
      { name: 'Veranda', priceMinor: 180_000, rowCount: 3, seatsPerRow: 8, sortOrder: 1 },
    ],
  },
];

function isOutsideRepository(filePath: string): boolean {
  const relative = path.relative(REPOSITORY_ROOT, path.resolve(filePath));
  return relative === '..' || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative);
}

function loadEnvironment(): string | null {
  const raw = process.env.SEED_ENV_FILE?.trim();

  if (!raw) {
    return null;
  }

  const envFile = path.resolve(raw);

  if (!isOutsideRepository(envFile)) {
    throw new Error(
      'SEED_ENV_FILE must point outside the repository so production secrets are never committed.',
    );
  }

  const result = loadEnvFile({ path: envFile, override: false, quiet: true });

  if (result.error) {
    throw new Error(`Unable to read SEED_ENV_FILE at ${envFile}.`);
  }

  return envFile;
}

function parseDatabaseUrl(raw: string): URL {
  let parsed: URL;

  try {
    parsed = new URL(raw);
  } catch {
    throw new Error('PROD_DATABASE_URL is not a valid connection URL.');
  }

  if (parsed.protocol !== 'postgres:' && parsed.protocol !== 'postgresql:') {
    throw new Error('PROD_DATABASE_URL must use the postgres:// or postgresql:// protocol.');
  }

  if (!parsed.hostname) {
    throw new Error('PROD_DATABASE_URL must include a database host.');
  }

  if (!parsed.pathname || parsed.pathname === '/') {
    throw new Error('PROD_DATABASE_URL must include a database name.');
  }

  return parsed;
}

function assertRemoteDatabase(parsed: URL): void {
  const hostname = parsed.hostname.replace(/^\[|\]$/g, '').toLowerCase();
  const isLocal =
    hostname === 'localhost' ||
    hostname === '0.0.0.0' ||
    hostname === '::1' ||
    hostname === 'host.docker.internal' ||
    /^127\./.test(hostname);

  if (!isLocal) {
    return;
  }

  const allowLocal =
    process.env.SEED_ALLOW_LOCAL === 'true' && process.env.NODE_ENV !== 'production';

  if (!allowLocal) {
    throw new Error(
      'Refusing to run the production seed against a local database. Set SEED_ALLOW_LOCAL=true only for a disposable local test, and never with NODE_ENV=production.',
    );
  }
}

function parseBcryptRounds(raw: string | undefined): number {
  if (!raw) {
    return 12;
  }

  const rounds = Number(raw);

  if (!Number.isInteger(rounds) || rounds < 10 || rounds > 14) {
    throw new Error('BCRYPT_ROUNDS must be an integer between 10 and 14.');
  }

  return rounds;
}

function loadConfig(): SeedConfig {
  const envFile = loadEnvironment();

  if (process.env.SEED_TARGET !== 'production') {
    throw new Error('Set SEED_TARGET=production to run this script.');
  }

  if (process.env.SEED_CONFIRM !== CONFIRMATION) {
    throw new Error(`Set SEED_CONFIRM=${CONFIRMATION} to confirm the production seed.`);
  }

  const databaseUrl = process.env.PROD_DATABASE_URL?.trim();

  if (!databaseUrl) {
    throw new Error('PROD_DATABASE_URL is required and must point at the production database.');
  }

  secretsToRedact.push(databaseUrl);

  const parsed = parseDatabaseUrl(databaseUrl);
  assertRemoteDatabase(parsed);

  if (parsed.password) {
    secretsToRedact.push(parsed.password);

    try {
      secretsToRedact.push(decodeURIComponent(parsed.password));
    } catch {
      // The encoded password is already covered by the full URL redaction.
    }
  }

  const credentialsFileRaw = process.env.SEED_CREDENTIALS_FILE?.trim();
  const credentialsFile = credentialsFileRaw
    ? path.resolve(credentialsFileRaw)
    : path.join(
        DEFAULT_CREDENTIALS_DIR,
        `eventsync-prod-seed-credentials-${new Date().toISOString().replace(/[:.]/g, '-')}.json`,
      );

  if (!isOutsideRepository(credentialsFile)) {
    throw new Error(
      'SEED_CREDENTIALS_FILE must point outside the repository so generated passwords are never committed.',
    );
  }

  return {
    databaseUrl,
    databaseLabel: `${parsed.host}${parsed.pathname}`,
    bcryptRounds: parseBcryptRounds(process.env.BCRYPT_ROUNDS),
    credentialsFile,
    envFile,
  };
}

function validateSeedData(): void {
  if (seedEvents.length < 10 || seedEvents.length > 15) {
    throw new Error('The production seed must define between 10 and 15 events.');
  }

  if (seedAccounts.filter((account) => account.role === 'ADMIN').length !== 1) {
    throw new Error('The production seed must define exactly one admin account.');
  }

  if (seedAccounts.filter((account) => account.role === 'ORGANIZER').length !== 3) {
    throw new Error('The production seed must define exactly three organizer accounts.');
  }

  const eventIds = new Set<string>();
  const eventTitles = new Set<string>();

  for (const event of seedEvents) {
    if (eventIds.has(event.id)) {
      throw new Error(`Duplicate event ID in seed data: ${event.id}`);
    }

    eventIds.add(event.id);

    const titleKey = event.title.trim().toLowerCase();

    if (eventTitles.has(titleKey)) {
      throw new Error(`Duplicate event title in seed data: ${event.title}`);
    }

    eventTitles.add(titleKey);

    if (!eventCategories.includes(event.category)) {
      throw new Error(`Unknown category for ${event.title}: ${event.category}`);
    }

    if (event.daysFromNow < 1 || event.durationHours < 1) {
      throw new Error(`Event ${event.title} must have a future start and a positive duration.`);
    }

    if (event.maxSeatsPerOrder < 1 || event.maxSeatsPerOrder > 6) {
      throw new Error(`Event ${event.title} has an invalid maxSeatsPerOrder.`);
    }

    if (!event.imageUrl.startsWith('https://')) {
      throw new Error(`Event ${event.title} must use an HTTPS cover image.`);
    }

    if (event.sections.length === 0) {
      throw new Error(`Event ${event.title} must have at least one seat section.`);
    }

    const sectionNames = new Set<string>();
    let totalSeats = 0;

    for (const section of event.sections) {
      if (sectionNames.has(section.name)) {
        throw new Error(`Duplicate section "${section.name}" in ${event.title}.`);
      }

      sectionNames.add(section.name);

      if (
        section.priceMinor < 100 ||
        section.priceMinor > 10_000_000 ||
        section.rowCount < 1 ||
        section.rowCount > 50 ||
        section.seatsPerRow < 1 ||
        section.seatsPerRow > 50
      ) {
        throw new Error(`Section "${section.name}" in ${event.title} has invalid values.`);
      }

      totalSeats += section.rowCount * section.seatsPerRow;
    }

    if (totalSeats < 1 || totalSeats > MAX_SEATS_PER_EVENT) {
      throw new Error(
        `Event ${event.title} has ${totalSeats} seats; the limit is ${MAX_SEATS_PER_EVENT}.`,
      );
    }
  }
}

function resolveEmail(account: AccountSeed): string {
  const email = (process.env[account.emailEnv]?.trim() || account.defaultEmail).toLowerCase();

  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error(`${account.emailEnv} is not a valid email address.`);
  }

  return email;
}

function validatePassword(password: string, label: string): void {
  if (password.length < 8 || password.length > 72) {
    throw new Error(`${label} must be between 8 and 72 characters.`);
  }

  if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) {
    throw new Error(`${label} must include at least one letter and one number.`);
  }
}

function resolvePassword(account: AccountSeed): { password: string; generated: boolean } {
  const provided = process.env[account.passwordEnv];

  if (provided) {
    validatePassword(provided, account.passwordEnv);
    secretsToRedact.push(provided);
    return { password: provided, generated: false };
  }

  const password = `Aa1!${randomBytes(18).toString('base64url')}`;
  validatePassword(password, 'Generated password');
  secretsToRedact.push(password);
  return { password, generated: true };
}

async function planAccounts(prisma: PrismaClient): Promise<AccountPlan[]> {
  const plans: AccountPlan[] = [];

  for (const account of seedAccounts) {
    const email = resolveEmail(account);
    const matches = await prisma.user.findMany({
      where: { email: { equals: email, mode: 'insensitive' } },
      select: { id: true, name: true, email: true, role: true },
    });

    if (matches.length > 1) {
      throw new Error(
        `Multiple users match ${email}. Resolve the duplicate accounts before seeding.`,
      );
    }

    const existing = matches[0] ?? null;

    if (existing && existing.role !== account.role) {
      throw new Error(
        `Existing account ${existing.email} has role ${existing.role}, but ${account.emailEnv} expects ${account.role}. Existing users are never modified; set ${account.emailEnv} to a different address.`,
      );
    }

    const password = existing ? null : resolvePassword(account);
    plans.push({
      seed: account,
      email,
      existing,
      password: password?.password ?? null,
      generatedPassword: password?.generated ?? false,
    });
  }

  return plans;
}

async function writeCredentialsFile(
  plans: AccountPlan[],
  credentialsFile: string,
): Promise<string | null> {
  const generated = plans.filter(
    (plan): plan is AccountPlan & { password: string } =>
      !plan.existing && plan.generatedPassword && plan.password !== null,
  );

  if (generated.length === 0) {
    return null;
  }

  await mkdir(path.dirname(credentialsFile), { recursive: true });

  const payload = {
    generatedAt: new Date().toISOString(),
    warning:
      'Store these credentials in a password manager and delete this file. These passwords are shown only once.',
    accounts: generated.map((plan) => ({
      name: plan.seed.name,
      email: plan.email,
      role: plan.seed.role,
      password: plan.password,
    })),
  };

  try {
    await writeFile(credentialsFile, `${JSON.stringify(payload, null, 2)}\n`, {
      mode: 0o600,
      flag: 'wx',
    });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'EEXIST') {
      throw new Error(
        `Credential file already exists at ${credentialsFile}. Move or delete it, or set SEED_CREDENTIALS_FILE to a new path.`,
        { cause: error },
      );
    }

    throw error;
  }

  return credentialsFile;
}

async function createAccounts(
  prisma: PrismaClient,
  plans: AccountPlan[],
  bcryptRounds: number,
): Promise<CreatedAccount[]> {
  const pending = plans.filter((plan) => !plan.existing);

  if (pending.length === 0) {
    return [];
  }

  const hashed = await Promise.all(
    pending.map(async (plan) => ({
      plan,
      passwordHash: await bcrypt.hash(plan.password as string, bcryptRounds),
    })),
  );

  const created: CreatedAccount[] = [];

  await prisma.$transaction(
    async (tx) => {
      for (const { plan, passwordHash } of hashed) {
        const user = await tx.user.create({
          data: {
            name: plan.seed.name,
            email: plan.email,
            passwordHash,
            role: plan.seed.role,
          },
          select: { id: true, name: true, email: true, role: true },
        });

        created.push({
          ...user,
          password: plan.password,
          generatedPassword: plan.generatedPassword,
        });
      }
    },
    { timeout: 30_000, maxWait: 10_000 },
  );

  return created;
}

function at(daysFromNow: number, utcHour: number, utcMinute: number): Date {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + daysFromNow);
  date.setUTCHours(utcHour, utcMinute, 0, 0);
  return date;
}

function rowLabel(index: number): string {
  let value = index;
  let label = '';

  do {
    label = String.fromCharCode(65 + (value % 26)) + label;
    value = Math.floor(value / 26) - 1;
  } while (value >= 0);

  return label;
}

function buildSeats(
  eventId: string,
  sectionId: string,
  section: SectionSeed,
): Prisma.SeatCreateManyInput[] {
  const seats: Prisma.SeatCreateManyInput[] = [];

  for (let rowIndex = 0; rowIndex < section.rowCount; rowIndex += 1) {
    for (let seatIndex = 0; seatIndex < section.seatsPerRow; seatIndex += 1) {
      seats.push({
        eventId,
        sectionId,
        rowLabel: rowLabel(rowIndex),
        seatNumber: seatIndex + 1,
        priceMinor: section.priceMinor,
        currency: 'INR',
      });
    }
  }

  return seats;
}

async function existingEvents(prisma: PrismaClient): Promise<{
  byId: Map<string, { id: string; title: string; status: string }>;
  byTitle: Map<string, { id: string; title: string; status: string }>;
}> {
  const ids = seedEvents.map((event) => event.id);
  const titleFilters: Prisma.EventWhereInput[] = seedEvents.map((event) => ({
    title: { equals: event.title, mode: 'insensitive' },
  }));

  const [byIdRows, byTitleRows] = await Promise.all([
    prisma.event.findMany({
      where: { id: { in: ids } },
      select: { id: true, title: true, status: true },
    }),
    prisma.event.findMany({
      where: { OR: titleFilters },
      select: { id: true, title: true, status: true },
    }),
  ]);

  return {
    byId: new Map(byIdRows.map((event) => [event.id, event])),
    byTitle: new Map(byTitleRows.map((event) => [event.title.trim().toLowerCase(), event])),
  };
}

async function createEvent(
  prisma: PrismaClient,
  seed: EventSeed,
  organizerId: string,
): Promise<{ startsAt: Date; seats: number }> {
  const startsAt = at(seed.daysFromNow, seed.utcHour, seed.utcMinute);
  const endsAt = new Date(startsAt.getTime() + seed.durationHours * 3_600_000);
  const expectedSeats = seed.sections.reduce(
    (total, section) => total + section.rowCount * section.seatsPerRow,
    0,
  );

  if (startsAt <= new Date()) {
    throw new Error(`Seed event ${seed.title} is not in the future.`);
  }

  await prisma.$transaction(
    async (tx) => {
      await tx.event.create({
        data: {
          id: seed.id,
          organizerId,
          title: seed.title,
          description: seed.description,
          category: seed.category,
          venueName: seed.venueName,
          address: seed.address,
          city: seed.city,
          imageUrl: seed.imageUrl,
          startsAt,
          endsAt,
          timezone: 'Asia/Kolkata',
          status: 'PUBLISHED',
          currency: 'INR',
          maxSeatsPerOrder: seed.maxSeatsPerOrder,
          publishedAt: new Date(),
        },
      });

      for (const section of seed.sections) {
        const createdSection = await tx.seatSection.create({
          data: {
            eventId: seed.id,
            name: section.name,
            priceMinor: section.priceMinor,
            currency: 'INR',
            rowCount: section.rowCount,
            seatsPerRow: section.seatsPerRow,
            sortOrder: section.sortOrder,
          },
          select: { id: true },
        });

        const seats = buildSeats(seed.id, createdSection.id, section);

        for (let index = 0; index < seats.length; index += 500) {
          await tx.seat.createMany({ data: seats.slice(index, index + 500) });
        }
      }

      const seatCount = await tx.seat.count({ where: { eventId: seed.id } });

      if (seatCount !== expectedSeats) {
        throw new Error(
          `Seat verification failed for ${seed.title}: expected ${expectedSeats}, found ${seatCount}.`,
        );
      }
    },
    { timeout: 30_000, maxWait: 10_000 },
  );

  return { startsAt, seats: expectedSeats };
}

function formatDate(date: Date): string {
  return `${date.toISOString()} (${new Intl.DateTimeFormat('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Asia/Kolkata',
  }).format(date)} IST)`;
}

function redact(message: string): string {
  let safe = message;

  for (const secret of secretsToRedact) {
    if (secret) {
      safe = safe.split(secret).join('[redacted]');
    }
  }

  return safe;
}

async function main(): Promise<void> {
  const config = loadConfig();
  validateSeedData();

  console.log('EventSync production seed (create-only)');
  console.log(`Database: ${config.databaseLabel}`);
  console.log(`Environment file: ${config.envFile ?? 'process environment'}`);
  console.log('Existing users, events, sections, and seats will not be modified.\n');

  const prisma = new PrismaClient({ datasourceUrl: config.databaseUrl });

  try {
    const plans = await planAccounts(prisma);
    const credentialsFile = await writeCredentialsFile(plans, config.credentialsFile);
    let createdAccounts: CreatedAccount[];

    try {
      createdAccounts = await createAccounts(prisma, plans, config.bcryptRounds);
    } catch (error) {
      if (credentialsFile) {
        await rm(credentialsFile, { force: true }).catch(() => {
          console.warn(
            `Account creation failed and the generated credentials file could not be removed: ${credentialsFile}`,
          );
        });
      }

      throw error;
    }

    const accountIds = new Map<AccountKey, string>();

    for (const plan of plans) {
      const created = createdAccounts.find((account) => account.email.toLowerCase() === plan.email);
      const id = plan.existing?.id ?? created?.id;

      if (!id) {
        throw new Error(`Could not resolve the account for ${plan.email} after creation.`);
      }

      accountIds.set(plan.seed.key, id);
    }

    console.log('Accounts:');

    for (const plan of plans) {
      if (plan.existing) {
        console.log(
          `  skipped  ${plan.email} (${plan.seed.role}) - already exists as ${plan.existing.role}`,
        );
      } else {
        console.log(`  created  ${plan.email} (${plan.seed.role})`);
      }
    }

    const existing = await existingEvents(prisma);
    const results: EventResult[] = [];

    for (const seed of seedEvents) {
      const byId = existing.byId.get(seed.id);

      if (byId) {
        results.push({
          status: 'skipped',
          seed,
          reason: `event ID already exists as "${byId.title}" (status ${byId.status})`,
        });
        continue;
      }

      const byTitle = existing.byTitle.get(seed.title.trim().toLowerCase());

      if (byTitle) {
        results.push({
          status: 'skipped',
          seed,
          reason: `an event named "${byTitle.title}" already exists (${byTitle.id}, status ${byTitle.status})`,
        });
        continue;
      }

      const organizerId = accountIds.get(seed.organizerKey);

      if (!organizerId) {
        throw new Error(`No organizer account resolved for ${seed.title}.`);
      }

      const created = await createEvent(prisma, seed, organizerId);
      results.push({ status: 'created', seed, startsAt: created.startsAt, seats: created.seats });
    }

    console.log('\nEvents:');
    let createdEvents = 0;
    let createdSeats = 0;

    for (const result of results) {
      if (result.status === 'created') {
        createdEvents += 1;
        createdSeats += result.seats;
        console.log(
          `  created  ${result.seed.title} - ${result.seats} seats - ${formatDate(result.startsAt)}`,
        );
      } else {
        console.log(`  skipped  ${result.seed.title} - ${result.reason}`);
      }
    }

    const skippedEvents = results.length - createdEvents;
    const skippedAccounts = plans.filter((plan) => plan.existing).length;

    console.log('\nSummary:');
    console.log(
      `  Accounts: ${plans.length - skippedAccounts} created, ${skippedAccounts} skipped.`,
    );
    console.log(`  Events:   ${createdEvents} created, ${skippedEvents} skipped.`);
    console.log(`  Seats:    ${createdSeats} created.`);

    if (credentialsFile) {
      console.log(`\nGenerated credentials file: ${credentialsFile}`);
      console.log(
        'Store those passwords in a password manager, then delete the file. They are not printed here.',
      );
    } else if (createdAccounts.some((account) => account.generatedPassword)) {
      console.log('\nNo credentials file was written.');
    }
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`\nProduction seed failed: ${redact(message)}`);
  process.exitCode = 1;
});
