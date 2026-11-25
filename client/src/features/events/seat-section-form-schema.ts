import { z } from 'zod';
import type { SeatSectionInput } from '@eventsync/shared';

export const seatSectionFormSchema = z.object({
  name: z.string().trim().min(2, 'Section name must be at least 2 characters').max(40),
  priceRupees: z
    .number('Enter a price')
    .int('Use whole rupees')
    .min(1, 'Price must be at least ₹1')
    .max(100_000, 'Price is too high'),
  rowCount: z.number('Enter a row count').int().min(1).max(50),
  seatsPerRow: z.number('Enter seats per row').int().min(1).max(50),
  sortOrder: z.number('Enter an order').int().min(0).max(100),
});

export type SeatSectionFormValues = z.infer<typeof seatSectionFormSchema>;

export function toSeatSectionInput(values: SeatSectionFormValues): SeatSectionInput {
  return {
    name: values.name.trim(),
    priceMinor: Math.round(values.priceRupees * 100),
    rowCount: values.rowCount,
    seatsPerRow: values.seatsPerRow,
    sortOrder: values.sortOrder,
  };
}
