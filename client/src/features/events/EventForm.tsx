import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { Link } from 'react-router-dom';
import { ArrowUpRight } from 'lucide-react';
import { eventCategories, type CreateEventInput } from '@eventsync/shared';
import { Button } from '../../components/ui/Button';
import { buttonStyles } from '../../components/ui/button-styles';
import { PaperField } from '../../components/ui/PaperField';
import { PaperSelect } from '../../components/ui/PaperSelect';
import { PaperTextarea } from '../../components/ui/PaperTextarea';
import { defaultStartLocal } from './event-format';
import {
  eventFormSchema,
  toEventPayload,
  type EventFormValues,
} from './event-form-schema';

type EventFormProps = {
  defaultValues?: Partial<EventFormValues>;
  submitLabel: string;
  submittingLabel: string;
  onSubmit: (input: CreateEventInput) => Promise<void>;
  cancelHref?: string;
  serverError?: string | null;
};

const baseDefaults: EventFormValues = {
  title: '',
  description: '',
  category: 'Live Music',
  venueName: '',
  address: '',
  city: '',
  imageUrl: '',
  startsAt: defaultStartLocal(),
  endsAt: '',
  timezone: 'Asia/Kolkata',
  maxSeatsPerOrder: 6,
};

export function EventForm({
  defaultValues,
  submitLabel,
  submittingLabel,
  onSubmit,
  cancelHref,
  serverError,
}: EventFormProps) {
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<EventFormValues>({
    resolver: zodResolver(eventFormSchema),
    defaultValues: { ...baseDefaults, ...defaultValues },
  });

  async function submit(values: EventFormValues) {
    await onSubmit(toEventPayload(values));
  }

  return (
    <form onSubmit={handleSubmit(submit)} className="space-y-5" noValidate>
      <section className="rounded-2xl border border-line bg-surface p-5 shadow-[var(--shadow-card)] sm:p-6">
        <div className="flex items-start gap-3 border-b border-line pb-4">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-accent-wash-soft text-[10px] font-bold text-action-hover">
            01
          </span>
          <div>
            <h2 className="font-display text-[18px] font-bold tracking-[-0.025em] text-ink-950">
              The basics
            </h2>
            <p className="mt-0.5 text-[11px] text-ink-500">
              What is it called, what kind of night is it, and why should someone come?
            </p>
          </div>
        </div>

        <div className="mt-5 grid gap-5 md:grid-cols-2">
          <div className="md:col-span-2">
            <PaperField
              label="Event title"
              placeholder="Midnight Frequencies"
              error={errors.title?.message}
              {...register('title')}
            />
          </div>

          <PaperSelect label="Category" error={errors.category?.message} {...register('category')}>
            {eventCategories.map((category) => (
              <option key={category} value={category}>
                {category}
              </option>
            ))}
          </PaperSelect>

          <PaperField
            label="Cover image URL"
            type="url"
            placeholder="https://images.unsplash.com/..."
            hint="Required before publishing."
            error={errors.imageUrl?.message}
            {...register('imageUrl')}
          />

          <div className="md:col-span-2">
            <PaperTextarea
              label="Description"
              placeholder="What is the room, who is on stage, and why should someone leave home for this?"
              hint="Draft freely. Publishing requires at least 40 characters."
              error={errors.description?.message}
              {...register('description')}
            />
          </div>
        </div>
      </section>

      <section className="rounded-2xl border border-line bg-surface p-5 shadow-[var(--shadow-card)] sm:p-6">
        <div className="flex items-start gap-3 border-b border-line pb-4">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-accent-wash-soft text-[10px] font-bold text-action-hover">
            02
          </span>
          <div>
            <h2 className="font-display text-[18px] font-bold tracking-[-0.025em] text-ink-950">
              Where and when
            </h2>
            <p className="mt-0.5 text-[11px] text-ink-500">
              The practical details that get people through the right door at the right time.
            </p>
          </div>
        </div>

        <div className="mt-5 grid gap-5 md:grid-cols-2">
          <PaperField
            label="Venue name"
            placeholder="The Humming Tree"
            error={errors.venueName?.message}
            {...register('venueName')}
          />

          <PaperField
            label="City"
            placeholder="Bengaluru"
            error={errors.city?.message}
            {...register('city')}
          />

          <div className="md:col-span-2">
            <PaperField
              label="Address"
              placeholder="Indiranagar, Bengaluru"
              error={errors.address?.message}
              {...register('address')}
            />
          </div>

          <PaperField
            label="Starts at"
            type="datetime-local"
            error={errors.startsAt?.message}
            {...register('startsAt')}
          />

          <PaperField
            label="Ends at"
            type="datetime-local"
            hint="Optional."
            error={errors.endsAt?.message}
            {...register('endsAt')}
          />

          <PaperSelect label="Timezone" error={errors.timezone?.message} {...register('timezone')}>
            <option value="Asia/Kolkata">Asia/Kolkata (IST)</option>
            <option value="Asia/Dubai">Asia/Dubai</option>
            <option value="Asia/Singapore">Asia/Singapore</option>
            <option value="UTC">UTC</option>
          </PaperSelect>

          <PaperSelect
            label="Max seats per order"
            error={errors.maxSeatsPerOrder?.message}
            {...register('maxSeatsPerOrder', { valueAsNumber: true })}
          >
            {[1, 2, 3, 4, 5, 6].map((count) => (
              <option key={count} value={count}>
                {count} {count === 1 ? 'seat' : 'seats'}
              </option>
            ))}
          </PaperSelect>
        </div>
      </section>

      {serverError ? (
        <div
          role="alert"
          className="rounded-xl border border-danger-500/25 bg-danger-100 px-4 py-3 text-[12px] leading-5 text-danger-600"
        >
          {serverError}
        </div>
      ) : null}

      <div className="flex flex-col gap-3 border-t border-line pt-5 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-[10px] leading-5 text-ink-400">
          Save as draft first. Publish after adding seats and prices.
        </p>
        <div className="flex items-center gap-2">
          {cancelHref ? (
            <Link to={cancelHref} className={buttonStyles({ variant: 'secondary', size: 'sm' })}>
              Cancel
            </Link>
          ) : null}
          <Button type="submit" size="md" disabled={isSubmitting}>
            {isSubmitting ? submittingLabel : submitLabel}
            {!isSubmitting ? <ArrowUpRight size={14} /> : null}
          </Button>
        </div>
      </div>
    </form>
  );
}
