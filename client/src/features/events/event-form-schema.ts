import { z } from 'zod';
import { eventCategorySchema, type CreateEventInput } from '@eventsync/shared';

const dateTimeLocal = z
  .string()
  .min(1, 'Choose a date and time')
  .refine((value) => !Number.isNaN(new Date(value).getTime()), 'Enter a valid date and time');

export const eventFormSchema = z
  .object({
    title: z.string().trim().min(3, 'Title must be at least 3 characters').max(120),
    description: z.string().trim().max(5000),
    category: eventCategorySchema,
    venueName: z.string().trim().min(2, 'Venue name must be at least 2 characters').max(120),
    address: z.string().trim().max(240),
    city: z.string().trim().min(2, 'City must be at least 2 characters').max(80),
    imageUrl: z.union([z.literal(''), z.url('Enter a valid image URL')]),
    startsAt: dateTimeLocal,
    endsAt: z.union([z.literal(''), dateTimeLocal]),
    timezone: z.string().min(1, 'Choose a timezone'),
    maxSeatsPerOrder: z.number().int().min(1).max(6),
  })
  .refine(
    (value) =>
      !value.endsAt || new Date(value.endsAt).getTime() > new Date(value.startsAt).getTime(),
    {
      message: 'End time must be after the start time',
      path: ['endsAt'],
    },
  );

export type EventFormValues = z.infer<typeof eventFormSchema>;

export function toEventPayload(values: EventFormValues): CreateEventInput {
  return {
    title: values.title.trim(),
    description: values.description.trim(),
    category: values.category,
    venueName: values.venueName.trim(),
    address: values.address.trim() || undefined,
    city: values.city.trim(),
    imageUrl: values.imageUrl.trim() || undefined,
    startsAt: new Date(values.startsAt).toISOString(),
    endsAt: values.endsAt ? new Date(values.endsAt).toISOString() : undefined,
    timezone: values.timezone,
    maxSeatsPerOrder: values.maxSeatsPerOrder,
  };
}
