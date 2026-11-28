import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { PrismaClient, type EventStatus, type Role } from '@prisma/client';

const prisma = new PrismaClient();

const seedUsers: Array<{
  name: string;
  email: string;
  password: string;
  role: Role;
}> = [
  {
    name: 'Aarav Mehta',
    email: 'customer@eventsync.dev',
    password: 'Customer@1234',
    role: 'CUSTOMER',
  },
  {
    name: 'Meera Kapoor',
    email: 'organizer@eventsync.dev',
    password: 'Organizer@1234',
    role: 'ORGANIZER',
  },
  {
    name: 'Riya Sharma',
    email: 'admin@eventsync.dev',
    password: 'Admin@1234',
    role: 'ADMIN',
  },
];

type SectionSeed = {
  name: string;
  priceMinor: number;
  rowCount: number;
  seatsPerRow: number;
  sortOrder: number;
};

type EventSeed = {
  id: string;
  title: string;
  description: string;
  category: string;
  venueName: string;
  address: string;
  city: string;
  imageUrl: string | null;
  daysFromNow: number;
  utcHour: number;
  utcMinute: number;
  durationHours: number;
  status: EventStatus;
  maxSeatsPerOrder: number;
  sections: SectionSeed[];
};

const unsplash = (id: string) =>
  `https://images.unsplash.com/${id}?auto=format&fit=crop&w=1600&q=85`;

const seedEvents: EventSeed[] = [
  {
    id: '8f1e2a10-0001-4c01-8a01-000000000001',
    title: 'Midnight Frequencies',
    description:
      'A late-night live set built around warm synths, patient grooves, and a room that knows how to listen. Two acts, no support slots, and a sound system tuned for the front row as much as the back.',
    category: 'Live Music',
    venueName: 'The Humming Tree',
    address: 'Indiranagar, Bengaluru',
    city: 'Bengaluru',
    imageUrl: unsplash('photo-1501386761578-eac5c94b800a'),
    daysFromNow: 6,
    utcHour: 14,
    utcMinute: 0,
    durationHours: 3,
    status: 'PUBLISHED',
    maxSeatsPerOrder: 4,
    sections: [
      { name: 'Floor', priceMinor: 125_000, rowCount: 8, seatsPerRow: 12, sortOrder: 0 },
      { name: 'Balcony', priceMinor: 85_000, rowCount: 4, seatsPerRow: 12, sortOrder: 1 },
    ],
  },
  {
    id: '8f1e2a10-0002-4c01-8a01-000000000002',
    title: 'Laugh Track Live',
    description:
      'Four comics, one microphone, and a room small enough that the punchlines land before the drink does. An evening of new material, crowded cuts, and the kind of laughter that leaves your face tired.',
    category: 'Comedy',
    venueName: 'The Comedy Store',
    address: 'Lower Parel, Mumbai',
    city: 'Mumbai',
    imageUrl: unsplash('photo-1585699324551-f6c309eedeca'),
    daysFromNow: 9,
    utcHour: 14,
    utcMinute: 30,
    durationHours: 2,
    status: 'PUBLISHED',
    maxSeatsPerOrder: 6,
    sections: [
      { name: 'General', priceMinor: 49_900, rowCount: 5, seatsPerRow: 10, sortOrder: 0 },
      { name: 'Front Row', priceMinor: 89_900, rowCount: 2, seatsPerRow: 10, sortOrder: 1 },
    ],
  },
  {
    id: '8f1e2a10-0003-4c01-8a01-000000000003',
    title: 'Clay & Conversation',
    description:
      'A slow morning at the wheel with a working ceramicist, good filter coffee, and no pressure to make something perfect. Clay, tools, firing, and a small group that leaves with a piece of their own.',
    category: 'Workshops',
    venueName: 'Paper Boat Studio',
    address: 'Jayanagar, Bengaluru',
    city: 'Bengaluru',
    imageUrl: unsplash('photo-1565193566173-7a0ee3dbe261'),
    daysFromNow: 12,
    utcHour: 5,
    utcMinute: 30,
    durationHours: 3,
    status: 'PUBLISHED',
    maxSeatsPerOrder: 2,
    sections: [
      { name: 'Studio Seat', priceMinor: 180_000, rowCount: 3, seatsPerRow: 6, sortOrder: 0 },
    ],
  },
  {
    id: '8f1e2a10-0004-4c01-8a01-000000000004',
    title: 'The Last Monsoon',
    description:
      'A new play about a family waiting out the rain in a house that is already leaking. Staged in the round, performed without an interval, and followed by a short conversation with the cast.',
    category: 'Theatre',
    venueName: 'Kamani Auditorium',
    address: 'Mandi House, New Delhi',
    city: 'Delhi',
    imageUrl: unsplash('photo-1507924538820-ede94a04019d'),
    daysFromNow: 15,
    utcHour: 13,
    utcMinute: 0,
    durationHours: 2,
    status: 'PUBLISHED',
    maxSeatsPerOrder: 4,
    sections: [
      { name: 'Stalls', priceMinor: 75_000, rowCount: 6, seatsPerRow: 10, sortOrder: 0 },
      { name: 'Balcony', priceMinor: 45_000, rowCount: 4, seatsPerRow: 12, sortOrder: 1 },
    ],
  },
  {
    id: '8f1e2a10-0005-4c01-8a01-000000000005',
    title: 'Neon Bazaar',
    description:
      'A sunset-to-midnight festival across two stages: leftfield electronic, live percussion, food stalls, and a small night market. Day passes include all stages; the VIP deck adds a seated bar and fast entry.',
    category: 'Festivals',
    venueName: 'Vagator Grounds',
    address: 'Vagator, North Goa',
    city: 'Goa',
    imageUrl: unsplash('photo-1533174072545-7a4b6ad7a6c3'),
    daysFromNow: 22,
    utcHour: 10,
    utcMinute: 30,
    durationHours: 8,
    status: 'PUBLISHED',
    maxSeatsPerOrder: 6,
    sections: [
      { name: 'Day Pass', priceMinor: 250_000, rowCount: 10, seatsPerRow: 10, sortOrder: 0 },
      { name: 'VIP Deck', priceMinor: 500_000, rowCount: 3, seatsPerRow: 8, sortOrder: 1 },
    ],
  },
  {
    id: '8f1e2a10-0006-4c01-8a01-000000000006',
    title: 'Sunday Soul Service',
    description:
      'A listening room for records that deserve the whole side. Bring nothing, sit close, and let the host walk through the stories behind the selections. Coffee and quiet conversation after.',
    category: 'Community',
    venueName: 'TIFA Working Studios',
    address: 'Camp, Pune',
    city: 'Pune',
    imageUrl: unsplash('photo-1517245386807-bb43f82c33c4'),
    daysFromNow: 4,
    utcHour: 5,
    utcMinute: 0,
    durationHours: 2,
    status: 'PUBLISHED',
    maxSeatsPerOrder: 2,
    sections: [
      { name: 'Listening Room', priceMinor: 60_000, rowCount: 4, seatsPerRow: 8, sortOrder: 0 },
    ],
  },
  {
    id: '8f1e2a10-0007-4c01-8a01-000000000007',
    title: 'After Hours: Warehouse',
    description:
      'A stripped-back late room with two residents and one guest. No phones on the floor, no first act, no rush. Doors at eleven, close when the room tells us to.',
    category: 'Late Night',
    venueName: 'antiSOCIAL',
    address: 'Lower Parel, Mumbai',
    city: 'Mumbai',
    imageUrl: unsplash('photo-1566737236500-c8ac43014a67'),
    daysFromNow: 2,
    utcHour: 17,
    utcMinute: 30,
    durationHours: 5,
    status: 'PUBLISHED',
    maxSeatsPerOrder: 4,
    sections: [
      { name: 'Standing Floor', priceMinor: 110_000, rowCount: 6, seatsPerRow: 10, sortOrder: 0 },
      { name: 'Mezzanine', priceMinor: 150_000, rowCount: 2, seatsPerRow: 8, sortOrder: 1 },
    ],
  },
  {
    id: '8f1e2a10-0008-4c01-8a01-000000000008',
    title: 'Open Mic for the Unguarded',
    description:
      'A first-timers-friendly open mic with a host who actually watches the set. Eight minutes each, a warm room, and a bar that keeps the noise down when someone is finding the joke.',
    category: 'Comedy',
    venueName: 'The Moonshine Project',
    address: 'Jubilee Hills, Hyderabad',
    city: 'Hyderabad',
    imageUrl: unsplash('photo-1516280440614-37939bbacd81'),
    daysFromNow: 7,
    utcHour: 13,
    utcMinute: 30,
    durationHours: 2,
    status: 'PUBLISHED',
    maxSeatsPerOrder: 4,
    sections: [{ name: 'General', priceMinor: 35_000, rowCount: 5, seatsPerRow: 8, sortOrder: 0 }],
  },
  {
    id: '8f1e2a10-0009-4c01-8a01-000000000009',
    title: 'Rooftop Brass & Bourbon',
    description:
      'A six-piece brass band, a rooftop at golden hour, and a short cocktail list built for the set break. An easy Friday with room to dance and a view over the city.',
    category: 'Live Music',
    venueName: 'The Terrace at Hudson',
    address: 'Indiranagar, Bengaluru',
    city: 'Bengaluru',
    imageUrl: null,
    daysFromNow: 30,
    utcHour: 14,
    utcMinute: 30,
    durationHours: 3,
    status: 'DRAFT',
    maxSeatsPerOrder: 4,
    sections: [],
  },
];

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

async function seedEvent(organizerId: string, seed: EventSeed) {
  const startsAt = at(seed.daysFromNow, seed.utcHour, seed.utcMinute);
  const endsAt = new Date(startsAt.getTime() + seed.durationHours * 3_600_000);
  const existing = await prisma.event.findUnique({ where: { id: seed.id } });

  const metadata = {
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
    status: seed.status,
    currency: 'INR',
    maxSeatsPerOrder: seed.maxSeatsPerOrder,
  };

  if (existing) {
    await prisma.event.update({
      where: { id: seed.id },
      data: {
        ...metadata,
        publishedAt:
          seed.status === 'PUBLISHED' ? (existing.publishedAt ?? new Date()) : existing.publishedAt,
      },
    });
    return;
  }

  await prisma.$transaction(async (tx) => {
    await tx.event.create({
      data: {
        id: seed.id,
        ...metadata,
        publishedAt: seed.status === 'PUBLISHED' ? new Date() : null,
      },
    });

    for (const sectionSeed of seed.sections) {
      const section = await tx.seatSection.create({
        data: {
          eventId: seed.id,
          name: sectionSeed.name,
          priceMinor: sectionSeed.priceMinor,
          currency: 'INR',
          rowCount: sectionSeed.rowCount,
          seatsPerRow: sectionSeed.seatsPerRow,
          sortOrder: sectionSeed.sortOrder,
        },
      });

      await tx.seat.createMany({
        data: Array.from({ length: sectionSeed.rowCount }, (_, rowIndex) =>
          Array.from({ length: sectionSeed.seatsPerRow }, (_, seatIndex) => ({
            eventId: seed.id,
            sectionId: section.id,
            rowLabel: rowLabel(rowIndex),
            seatNumber: seatIndex + 1,
            priceMinor: sectionSeed.priceMinor,
            currency: 'INR',
          })),
        ).flat(),
      });
    }
  });
}

async function main() {
  const rounds = Number(process.env.BCRYPT_ROUNDS ?? 12);

  for (const account of seedUsers) {
    const passwordHash = await bcrypt.hash(account.password, rounds);

    await prisma.user.upsert({
      where: { email: account.email },
      update: {
        name: account.name,
        passwordHash,
        role: account.role,
      },
      create: {
        name: account.name,
        email: account.email,
        passwordHash,
        role: account.role,
      },
    });
  }

  const organizer = await prisma.user.findUniqueOrThrow({
    where: { email: 'organizer@eventsync.dev' },
  });

  for (const seed of seedEvents) {
    await seedEvent(organizer.id, seed);
  }

  const published = seedEvents.filter((seed) => seed.status === 'PUBLISHED').length;
  const seats = seedEvents.reduce(
    (total, seed) =>
      total +
      seed.sections.reduce(
        (sectionTotal, section) => sectionTotal + section.rowCount * section.seatsPerRow,
        0,
      ),
    0,
  );

  console.log('Seeded test accounts:');
  for (const account of seedUsers) {
    console.log(`  ${account.role.padEnd(9)} ${account.email} / ${account.password}`);
  }
  console.log(`Seeded ${published} published events and 1 draft (${seats} seats).`);
}

main()
  .catch((error) => {
    console.error('Seed failed', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
