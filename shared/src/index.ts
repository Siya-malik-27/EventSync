import { z } from 'zod';

/** Roles are server-assigned only; clients can never submit this field. */
export const roleSchema = z.enum(['CUSTOMER', 'ORGANIZER', 'ADMIN']);
export type UserRole = z.infer<typeof roleSchema>;

export const eventStatusSchema = z.enum(['DRAFT', 'PUBLISHED', 'UNPUBLISHED', 'ARCHIVED']);
export type EventStatus = z.infer<typeof eventStatusSchema>;

export const bookingStatusSchema = z.enum([
  'PENDING_PAYMENT',
  'CONFIRMED',
  'EXPIRED',
  'CANCELLED',
  'PAYMENT_REVIEW',
]);
export type BookingStatus = z.infer<typeof bookingStatusSchema>;

export const paymentStatusSchema = z.enum([
  'CREATED',
  'AUTHORIZED',
  'CAPTURED',
  'FAILED',
  'REFUND_REQUIRED',
  'REFUNDED',
]);
export type PaymentStatus = z.infer<typeof paymentStatusSchema>;

const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email('Enter a valid email address'));

const passwordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(72, 'Password must be at most 72 characters')
  .regex(/[A-Za-z]/, 'Password must include a letter')
  .regex(/\d/, 'Password must include a number');

export const registerInputSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'Name must be at least 2 characters')
    .max(80, 'Name must be at most 80 characters'),
  email: emailSchema,
  password: passwordSchema,
});

export const loginInputSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, 'Password is required').max(72),
});

export const publicUserSchema = z.object({
  id: z.string(),
  name: z.string(),
  email: z.string(),
  role: roleSchema,
  createdAt: z.iso.datetime(),
});

export type RegisterInput = z.infer<typeof registerInputSchema>;
export type LoginInput = z.infer<typeof loginInputSchema>;
export type PublicUser = z.infer<typeof publicUserSchema>;

export type AuthResponse = {
  user: PublicUser;
  accessToken: string;
};

export type ApiErrorBody = {
  error: {
    code: string;
    message: string;
    details?: unknown;
    requestId?: string;
  };
};

export const eventCategories = [
  'Live Music',
  'Comedy',
  'Festivals',
  'Workshops',
  'Theatre',
  'Late Night',
  'Community',
] as const;

export const eventCategorySchema = z.enum(eventCategories);
export type EventCategory = z.infer<typeof eventCategorySchema>;

const timeZoneSchema = z
  .string()
  .trim()
  .min(1, 'Timezone is required')
  .max(64)
  .refine((value) => {
    try {
      new Intl.DateTimeFormat('en-US', { timeZone: value });
      return true;
    } catch {
      return false;
    }
  }, 'Enter a valid IANA timezone');

const optionalAddressSchema = z.preprocess(
  (value) => (value === '' ? undefined : value),
  z.string().trim().max(240).optional(),
);

const optionalImageUrlSchema = z.preprocess(
  (value) => (value === '' ? undefined : value),
  z.string().trim().max(1000).pipe(z.url('Enter a valid image URL')).optional(),
);

const optionalEndsAtSchema = z.preprocess(
  (value) => (value === '' ? undefined : value),
  z.iso.datetime().optional(),
);

/**
 * Keep defaults out of `eventFields` so `updateEventInputSchema.partial()` cannot
 * inject missing values into a PATCH. Zod applies `.default()` even to optional
 * keys, which would otherwise wipe a description or reset the seat cap.
 */
const eventFields = {
  title: z.string().trim().min(3, 'Title must be at least 3 characters').max(120),
  description: z.string().trim().max(5000),
  category: eventCategorySchema,
  venueName: z.string().trim().min(2, 'Venue name must be at least 2 characters').max(120),
  address: optionalAddressSchema,
  city: z.string().trim().min(2, 'City must be at least 2 characters').max(80),
  imageUrl: optionalImageUrlSchema,
  startsAt: z.iso.datetime(),
  endsAt: optionalEndsAtSchema,
  timezone: timeZoneSchema,
  maxSeatsPerOrder: z.number().int().min(1).max(6),
};

export const createEventInputSchema = z
  .object({
    ...eventFields,
    description: eventFields.description.default(''),
    timezone: eventFields.timezone.default('Asia/Kolkata'),
    maxSeatsPerOrder: eventFields.maxSeatsPerOrder.default(6),
  })
  .superRefine((value, ctx) => {
    if (value.endsAt && new Date(value.endsAt) <= new Date(value.startsAt)) {
      ctx.addIssue({
        code: 'custom',
        message: 'End time must be after the start time',
        path: ['endsAt'],
      });
    }
  });

export const updateEventInputSchema = z
  .object(eventFields)
  .partial()
  .superRefine((value, ctx) => {
    if (Object.keys(value).length === 0) {
      ctx.addIssue({
        code: 'custom',
        message: 'At least one field is required',
        path: [],
      });
    }

    if (value.startsAt && value.endsAt && new Date(value.endsAt) <= new Date(value.startsAt)) {
      ctx.addIssue({
        code: 'custom',
        message: 'End time must be after the start time',
        path: ['endsAt'],
      });
    }
  });

export const seatSectionInputSchema = z.object({
  name: z.string().trim().min(2, 'Section name must be at least 2 characters').max(40),
  priceMinor: z.number().int().min(100, 'Price must be at least ₹1').max(10_000_000),
  rowCount: z.number().int().min(1).max(50),
  seatsPerRow: z.number().int().min(1).max(50),
  sortOrder: z.number().int().min(0).max(100).default(0),
});

export const eventListQuerySchema = z
  .object({
    q: z.string().trim().max(100).optional(),
    category: eventCategorySchema.optional(),
    city: z.string().trim().min(1).max(80).optional(),
    from: z.iso.datetime().optional(),
    to: z.iso.datetime().optional(),
    limit: z.coerce.number().int().min(1).max(24).default(12),
    cursor: z.string().max(500).optional(),
  })
  .superRefine((value, ctx) => {
    if (value.from && value.to && new Date(value.to) < new Date(value.from)) {
      ctx.addIssue({
        code: 'custom',
        message: 'End date must be after the start date',
        path: ['to'],
      });
    }
  });

export const eventIdParamsSchema = z.object({
  id: z.uuid(),
});

export const eventSectionParamsSchema = z.object({
  id: z.uuid(),
  sectionId: z.uuid(),
});

export type CreateEventInput = z.infer<typeof createEventInputSchema>;
export type UpdateEventInput = z.infer<typeof updateEventInputSchema>;
export type SeatSectionInput = z.infer<typeof seatSectionInputSchema>;
export type EventListQuery = z.infer<typeof eventListQuerySchema>;

export type SeatSectionDetail = {
  id: string;
  name: string;
  priceMinor: number;
  currency: string;
  rowCount: number;
  seatsPerRow: number;
  seatCount: number;
  sortOrder: number;
};

export type EventSummary = {
  id: string;
  title: string;
  description: string;
  category: EventCategory;
  venueName: string;
  city: string;
  imageUrl: string | null;
  startsAt: string;
  endsAt: string | null;
  timezone: string;
  minPriceMinor: number;
  currency: string;
  seatCount: number;
  sectionCount: number;
  organizerName: string;
};

export type EventDetail = EventSummary & {
  address: string | null;
  maxSeatsPerOrder: number;
  publishedAt: string | null;
  sections: SeatSectionDetail[];
};

export type OrganizerEventSummary = {
  id: string;
  title: string;
  category: EventCategory;
  venueName: string;
  city: string;
  imageUrl: string | null;
  startsAt: string;
  status: EventStatus;
  sectionCount: number;
  seatCount: number;
  updatedAt: string;
};

export type OrganizerEventDetail = {
  id: string;
  title: string;
  description: string;
  category: EventCategory;
  venueName: string;
  address: string | null;
  city: string;
  imageUrl: string | null;
  startsAt: string;
  endsAt: string | null;
  timezone: string;
  status: EventStatus;
  currency: string;
  maxSeatsPerOrder: number;
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
  sectionCount: number;
  seatCount: number;
  sections: SeatSectionDetail[];
};

export type EventListResponse = {
  events: EventSummary[];
  nextCursor: string | null;
};

export type EventResponse = {
  event: EventDetail;
};

export type OrganizerEventListResponse = {
  events: OrganizerEventSummary[];
};

export type OrganizerEventResponse = {
  event: OrganizerEventDetail;
};

export const seatHoldInputSchema = z
  .object({
    seatIds: z
      .array(z.uuid())
      .min(1, 'Select at least one seat')
      .max(6, 'You can hold at most 6 seats'),
  })
  .superRefine((value, ctx) => {
    if (new Set(value.seatIds).size !== value.seatIds.length) {
      ctx.addIssue({
        code: 'custom',
        message: 'Each seat can be selected only once',
        path: ['seatIds'],
      });
    }
  });

export const holdIdParamsSchema = z.object({
  id: z.uuid(),
});

export const joinEventRoomSchema = z.object({
  eventId: z.uuid(),
});

export type SeatHoldInput = z.infer<typeof seatHoldInputSchema>;

export type SeatAvailabilityStatus = 'AVAILABLE' | 'HELD' | 'BOOKED';

export type SeatMapSeat = {
  id: string;
  rowLabel: string;
  seatNumber: number;
  priceMinor: number;
  currency: string;
  status: SeatAvailabilityStatus;
  heldByMe: boolean;
};

export type SeatMapRow = {
  label: string;
  seats: SeatMapSeat[];
};

export type SeatMapSection = {
  id: string;
  name: string;
  priceMinor: number;
  currency: string;
  rowCount: number;
  seatsPerRow: number;
  sortOrder: number;
  rows: SeatMapRow[];
};

export type EventSeatMap = {
  event: {
    id: string;
    title: string;
    venueName: string;
    city: string;
    startsAt: string;
    timezone: string;
    currency: string;
    maxSeatsPerOrder: number;
    seatCount: number;
  };
  sections: SeatMapSection[];
  serverTime: string;
  version: number;
};

export type EventSeatMapResponse = {
  seatMap: EventSeatMap;
};

export type SeatHold = {
  id: string;
  eventId: string;
  seatIds: string[];
  seatCount: number;
  expiresAt: string;
  createdAt: string;
  serverTime: string;
};

export type SeatHoldResponse = {
  hold: SeatHold;
};

export type SeatHoldRelease = {
  eventId: string;
  seatIds: string[];
  releasedAt: string;
  version: number;
};

export type SeatHoldReleaseResponse = {
  release: SeatHoldRelease;
};

export type SeatRealtimePayload = {
  eventId: string;
  seatIds: string[];
  expiresAt?: string;
  version: number;
  reason?: 'released' | 'expired';
};

export type AvailabilityRefreshPayload = {
  eventId: string;
};

/* ------------------------------------------------------------------------- */
/* M4 — bookings, payments, and QR tickets                                    */
/* ------------------------------------------------------------------------- */

export const createBookingInputSchema = z.object({
  holdId: z.uuid(),
  idempotencyKey: z.string().trim().min(8).max(100).optional(),
});

export const bookingIdParamsSchema = z.object({
  id: z.uuid(),
});

export const paymentVerifyInputSchema = z.object({
  orderId: z.string().trim().min(8).max(100),
  paymentId: z.string().trim().min(8).max(100),
  signature: z.string().trim().min(32).max(256),
});

export const mockPaymentInputSchema = z.object({
  bookingId: z.uuid(),
  outcome: z.enum(['success', 'failure']),
});

export const ticketIdParamsSchema = z.object({
  id: z.uuid(),
});

export const ticketVerifyInputSchema = z.object({
  token: z.string().trim().min(20).max(4_096),
  redeem: z.boolean().default(false),
});

export type CreateBookingInput = z.infer<typeof createBookingInputSchema>;
export type PaymentVerifyInput = z.infer<typeof paymentVerifyInputSchema>;
export type MockPaymentInput = z.infer<typeof mockPaymentInputSchema>;
export type TicketVerifyInput = z.infer<typeof ticketVerifyInputSchema>;

export type BookingEventSummary = {
  id: string;
  title: string;
  venueName: string;
  city: string;
  imageUrl: string | null;
  startsAt: string;
  timezone: string;
};

export type BookingSeatSummary = {
  id: string;
  rowLabel: string;
  seatNumber: number;
  sectionName: string;
  priceMinor: number;
  currency: string;
};

export type TicketStatus = 'VALID' | 'REDEEMED' | 'VOID';

export type TicketSummary = {
  id: string;
  status: TicketStatus;
  qrVersion: number;
  issuedAt: string;
  redeemedAt: string | null;
  seat: BookingSeatSummary;
};

export type BookingSummary = {
  id: string;
  reference: string;
  status: BookingStatus;
  amountMinor: number;
  currency: string;
  expiresAt: string;
  createdAt: string;
  confirmedAt: string | null;
  seatCount: number;
  ticketCount: number;
  paymentStatus: PaymentStatus | null;
  event: BookingEventSummary;
  seats: BookingSeatSummary[];
};

export type BookingDetail = BookingSummary & {
  tickets: TicketSummary[];
};

export type CheckoutSession = {
  mode: 'razorpay' | 'mock';
  testMode: true;
  orderId: string;
  keyId: string | null;
  amountMinor: number;
  currency: string;
  bookingReference: string;
  prefill: {
    name: string;
    email: string;
  };
};

export type BookingCheckoutResponse = {
  booking: BookingSummary;
  checkout: CheckoutSession | null;
  serverTime: string;
};

export type BookingDetailResponse = {
  booking: BookingDetail;
  checkout: CheckoutSession | null;
  serverTime: string;
};

export type BookingListResponse = {
  bookings: BookingSummary[];
};

export type PaymentVerifyResponse = {
  booking: BookingDetail;
  outcome: 'CONFIRMED' | 'ALREADY_CONFIRMED' | 'PAYMENT_REVIEW';
  message: string;
};

export type MockPaymentResult =
  | {
      result: 'captured';
      orderId: string;
      paymentId: string;
      signature: string;
      testMode: true;
    }
  | {
      result: 'failed';
      message: string;
      testMode: true;
    };

export type TicketDetail = TicketSummary & {
  event: BookingEventSummary;
  bookingReference: string;
  qrToken: string;
  qrPayload: string;
};

export type TicketResponse = {
  ticket: TicketDetail;
  serverTime: string;
};

export type TicketVerifyResponse = {
  valid: true;
  redeemedNow: boolean;
  alreadyRedeemed: boolean;
  ticket: TicketSummary;
  event: BookingEventSummary;
  message: string;
  serverTime: string;
};

/* ------------------------------------------------------------------------- */
/* M5 - dashboards, moderation, and payment-review operations                  */
/* ------------------------------------------------------------------------- */

const optionalQueryText = z.string().trim().max(100).optional();

const paginationFields = {
  limit: z.coerce.number().int().min(1).max(100).default(50),
  offset: z.coerce.number().int().min(0).max(10_000).default(0),
};

export const adminUserListQuerySchema = z.object({
  q: optionalQueryText,
  role: roleSchema.optional(),
  ...paginationFields,
});

export const adminUserParamsSchema = z.object({ id: z.uuid() });

export const adminUpdateRoleInputSchema = z.object({
  role: roleSchema,
  note: z.string().trim().max(500).optional(),
});

export const adminEventListQuerySchema = z.object({
  q: optionalQueryText,
  status: eventStatusSchema.optional(),
  ...paginationFields,
});

export const adminEventParamsSchema = z.object({ id: z.uuid() });

export const adminModerateEventInputSchema = z.object({
  action: z.enum(['unpublish', 'restore', 'archive']),
  note: z.string().trim().max(500).optional(),
});

export const adminBookingListQuerySchema = z.object({
  q: optionalQueryText,
  status: bookingStatusSchema.optional(),
  paymentStatus: paymentStatusSchema.optional(),
  ...paginationFields,
});

export const adminBookingParamsSchema = z.object({ id: z.uuid() });

export const adminCancelBookingInputSchema = z.object({
  reason: z.string().trim().min(3, 'Give a short reason').max(500),
});

export const adminPaymentReviewListQuerySchema = z.object({
  state: z.enum(['OPEN', 'RESOLVED', 'ALL']).default('OPEN'),
  ...paginationFields,
});

export const adminPaymentReviewParamsSchema = z.object({ paymentId: z.uuid() });

export const adminPaymentReviewNoteInputSchema = z.object({
  note: z.string().trim().max(500).optional(),
});

export type AdminUserListQuery = z.infer<typeof adminUserListQuerySchema>;
export type AdminUpdateRoleInput = z.infer<typeof adminUpdateRoleInputSchema>;
export type AdminEventListQuery = z.infer<typeof adminEventListQuerySchema>;
export type AdminModerateEventInput = z.infer<typeof adminModerateEventInputSchema>;
export type AdminBookingListQuery = z.infer<typeof adminBookingListQuerySchema>;
export type AdminCancelBookingInput = z.infer<typeof adminCancelBookingInputSchema>;
export type AdminPaymentReviewListQuery = z.infer<typeof adminPaymentReviewListQuerySchema>;

export type AuditAction =
  | 'USER_ROLE_CHANGED'
  | 'EVENT_MODERATED'
  | 'BOOKING_CANCELLED'
  | 'PAYMENT_REVIEW_RECHECKED'
  | 'PAYMENT_REFUND_INITIATED'
  | 'PAYMENT_REFUND_VERIFIED'
  | 'PAYMENT_REVIEW_CLOSED_NOT_CAPTURED';

export type AuditLogEntry = {
  id: string;
  action: string;
  entityType: string;
  entityId: string | null;
  metadata: Record<string, unknown> | null;
  actor: {
    id: string;
    name: string;
    email: string;
    role: UserRole;
  } | null;
  createdAt: string;
};

export type AdminOverview = {
  generatedAt: string;
  currency: string;
  users: {
    total: number;
    customers: number;
    organizers: number;
    admins: number;
  };
  events: {
    total: number;
    draft: number;
    published: number;
    unpublished: number;
    archived: number;
    upcoming: number;
  };
  bookings: {
    total: number;
    pendingPayment: number;
    confirmed: number;
    expired: number;
    cancelled: number;
    paymentReview: number;
  };
  payments: {
    capturedMinor: number;
    refundRequiredMinor: number;
    refundedMinor: number;
    capturedCount: number;
    refundRequiredCount: number;
    refundedCount: number;
  };
  tickets: {
    issued: number;
    valid: number;
    redeemed: number;
    void: number;
  };
  reviews: {
    open: number;
  };
  recentAudit: AuditLogEntry[];
};

export type AdminUserSummary = PublicUser & {
  lastLoginAt: string | null;
  counts: {
    eventsOwned: number;
    bookingsMade: number;
  };
};

export type AdminUserListResponse = {
  users: AdminUserSummary[];
  total: number;
};

export type AdminUserResponse = {
  user: AdminUserSummary;
  message: string;
};

export type AdminEventSummary = {
  id: string;
  title: string;
  status: EventStatus;
  category: EventCategory;
  venueName: string;
  city: string;
  imageUrl: string | null;
  startsAt: string;
  publishedAt: string | null;
  createdAt: string;
  organizer: {
    id: string;
    name: string;
    email: string;
  };
  sectionCount: number;
  seatCount: number;
  confirmedBookings: number;
  seatsSold: number;
  ticketsRedeemed: number;
  revenueMinor: number;
  currency: string;
};

export type AdminEventListResponse = {
  events: AdminEventSummary[];
  total: number;
};

export type AdminEventResponse = {
  event: AdminEventSummary;
  message: string;
};

export type AdminBookingPayment = {
  id: string;
  status: PaymentStatus;
  provider: string;
  providerOrderId: string;
  providerPaymentId: string | null;
  amountMinor: number;
  currency: string;
  method: string | null;
  verifiedAt: string | null;
  refundProviderId: string | null;
  refundAmountMinor: number | null;
  refundedAt: string | null;
  reviewResolvedAt: string | null;
  reviewResolvedBy: {
    id: string;
    name: string;
  } | null;
};

export type AdminBookingSummary = {
  id: string;
  reference: string;
  status: BookingStatus;
  amountMinor: number;
  currency: string;
  createdAt: string;
  expiresAt: string;
  confirmedAt: string | null;
  seatCount: number;
  ticketCount: number;
  ticketsRedeemed: number;
  customer: {
    id: string;
    name: string;
    email: string;
  };
  event: {
    id: string;
    title: string;
    status: EventStatus;
    startsAt: string;
    city: string;
    organizerId: string;
    organizerName: string;
  };
  payment: AdminBookingPayment | null;
};

export type AdminBookingDetail = AdminBookingSummary & {
  seats: BookingSeatSummary[];
  tickets: TicketSummary[];
  audit: AuditLogEntry[];
};

export type AdminBookingListResponse = {
  bookings: AdminBookingSummary[];
  total: number;
};

export type AdminBookingDetailResponse = {
  booking: AdminBookingDetail;
};

export type AdminBookingActionResponse = {
  booking: AdminBookingSummary;
  message: string;
};

export type AdminPaymentReviewSummary = {
  payment: AdminBookingPayment;
  booking: {
    id: string;
    reference: string;
    status: BookingStatus;
    amountMinor: number;
    currency: string;
    createdAt: string;
    expiresAt: string;
    seatCount: number;
  };
  customer: {
    id: string;
    name: string;
    email: string;
  };
  event: {
    id: string;
    title: string;
    status: EventStatus;
    startsAt: string;
    organizerName: string;
  };
};

export type AdminPaymentReviewDetail = AdminPaymentReviewSummary & {
  seats: BookingSeatSummary[];
  tickets: TicketSummary[];
  audit: AuditLogEntry[];
};

export type AdminPaymentReviewListResponse = {
  reviews: AdminPaymentReviewSummary[];
  total: number;
};

export type AdminPaymentReviewDetailResponse = {
  review: AdminPaymentReviewDetail;
};

export type AdminPaymentReviewActionResponse = {
  review: AdminPaymentReviewDetail;
  message: string;
};

export type AdminReviewRecheckResponse = AdminPaymentReviewActionResponse & {
  providerPaymentStatus: 'created' | 'authorized' | 'captured' | 'failed';
};

export type AdminRefundInitiationResponse = {
  refund: {
    id: string;
    status: 'pending' | 'processed' | 'failed';
    amountMinor: number;
    currency: string;
  };
  message: string;
};

export type AdminRefundVerificationResponse = AdminPaymentReviewActionResponse & {
  refundVerified: true;
};

export type OrganizerMetrics = {
  capacity: number;
  seatsSold: number;
  confirmedBookings: number;
  pendingBookings: number;
  reviewBookings: number;
  ticketsIssued: number;
  ticketsRedeemed: number;
  revenueMinor: number;
  currency: string;
};

export type OrganizerEventPerformance = OrganizerMetrics & {
  id: string;
  title: string;
  status: EventStatus;
  startsAt: string;
  city: string;
  imageUrl: string | null;
  sectionCount: number;
  sellThroughPct: number;
};

export type OrganizerRecentBooking = {
  id: string;
  reference: string;
  status: BookingStatus;
  amountMinor: number;
  currency: string;
  createdAt: string;
  seatCount: number;
  paymentStatus: PaymentStatus | null;
  customerName: string;
  event: {
    id: string;
    title: string;
  };
};

export type OrganizerDashboard = {
  generatedAt: string;
  currency: string;
  totals: OrganizerMetrics & {
    eventCount: number;
    publishedEvents: number;
    upcomingEvents: number;
    ticketsValid: number;
  };
  events: OrganizerEventPerformance[];
  recentBookings: OrganizerRecentBooking[];
};

export type OrganizerSectionPerformance = {
  id: string;
  name: string;
  priceMinor: number;
  currency: string;
  seatCount: number;
  sold: number;
  available: number;
  sellThroughPct: number;
};

export type OrganizerBookingRow = {
  id: string;
  reference: string;
  status: BookingStatus;
  amountMinor: number;
  currency: string;
  createdAt: string;
  confirmedAt: string | null;
  seatCount: number;
  ticketCount: number;
  ticketsRedeemed: number;
  paymentStatus: PaymentStatus | null;
  customer: {
    id: string;
    name: string;
    email: string;
  };
};

export type OrganizerAttendee = {
  ticketId: string;
  status: TicketStatus;
  sectionName: string;
  seatLabel: string;
  customerName: string;
  customerEmail: string;
  bookingReference: string;
  issuedAt: string;
  redeemedAt: string | null;
};

export type OrganizerEventAnalytics = {
  generatedAt: string;
  event: {
    id: string;
    title: string;
    status: EventStatus;
    startsAt: string;
    endsAt: string | null;
    city: string;
    venueName: string;
    imageUrl: string | null;
    currency: string;
  };
  summary: OrganizerMetrics & {
    ticketsValid: number;
    sellThroughPct: number;
  };
  sections: OrganizerSectionPerformance[];
  bookings: OrganizerBookingRow[];
  attendees: OrganizerAttendee[];
};

export type OrganizerDashboardResponse = {
  dashboard: OrganizerDashboard;
};

export type OrganizerEventAnalyticsResponse = {
  analytics: OrganizerEventAnalytics;
};

