export const MAX_SEATS_PER_HOLD = 6;

export const HOLD_EXPIRY_ZSET = 'hold:expiry';

export const seatKeyPrefix = 'seat:';
export const seatKey = (eventId: string, seatId: string) => `${seatKeyPrefix}${eventId}:${seatId}`;
export const holdKey = (holdId: string) => `hold:${holdId}`;
export const holdExpiryDataKey = (holdId: string) => `hold:expiry-data:${holdId}`;
export const eventVersionPrefix = 'event:version:';
export const eventVersionKey = (eventId: string) => `${eventVersionPrefix}${eventId}`;
