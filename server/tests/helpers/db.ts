import { prisma } from '../../src/lib/prisma';
import { redis } from '../../src/lib/redis';

/**
 * Test-only reset. The table list is static and contains no user input, so the
 * use of executeRawUnsafe is safe here.
 */
export async function resetDatabase(): Promise<void> {
  await prisma.$executeRawUnsafe(`
    TRUNCATE TABLE
      "AuditLog",
      "WebhookEvent",
      "Ticket",
      "Payment",
      "SeatAllocation",
      "BookingSeat",
      "Booking",
      "Seat",
      "SeatSection",
      "Event",
      "RefreshToken",
      "User"
    CASCADE;
  `);

  await redis.flushdb();
}
