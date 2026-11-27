import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Check, Lock, Pencil, Plus, Trash2, X } from 'lucide-react';
import type { OrganizerEventDetail, SeatSectionDetail } from '@eventsync/shared';
import { Button } from '../../components/ui/Button';
import { buttonStyles } from '../../components/ui/button-styles';
import { PaperField } from '../../components/ui/PaperField';
import { ApiError } from '../../lib/api';
import { createSeatSection, deleteSeatSection, updateSeatSection } from './event-api';
import { formatMoney } from './event-format';
import {
  seatSectionFormSchema,
  toSeatSectionInput,
  type SeatSectionFormValues,
} from './seat-section-form-schema';

const MAX_SEATS_PER_EVENT = 1_000;

function nextSortOrder(event: OrganizerEventDetail): number {
  return event.sections.reduce((max, section) => Math.max(max, section.sortOrder), -1) + 1;
}

export function SeatSectionEditor({
  event,
  onEventChange,
  onNotice,
}: {
  event: OrganizerEventDetail;
  onEventChange: (event: OrganizerEventDetail) => void;
  onNotice: (message: string) => void;
}) {
  const locked = event.status !== 'DRAFT';
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<SeatSectionFormValues>({
    resolver: zodResolver(seatSectionFormSchema),
    defaultValues: { name: '', priceRupees: 500, rowCount: 4, seatsPerRow: 10, sortOrder: 0 },
  });

  const rowCount = Number(watch('rowCount') || 0);
  const seatsPerRow = Number(watch('seatsPerRow') || 0);
  const requestedSeats = rowCount * seatsPerRow;

  function openCreate() {
    setEditingId(null);
    setFormError(null);
    reset({
      name: '',
      priceRupees: 500,
      rowCount: 4,
      seatsPerRow: 10,
      sortOrder: nextSortOrder(event),
    });
    setFormOpen(true);
  }

  function openEdit(section: SeatSectionDetail) {
    setEditingId(section.id);
    setFormError(null);
    reset({
      name: section.name,
      priceRupees: section.priceMinor / 100,
      rowCount: section.rowCount,
      seatsPerRow: section.seatsPerRow,
      sortOrder: section.sortOrder,
    });
    setFormOpen(true);
  }

  function closeForm() {
    setFormOpen(false);
    setEditingId(null);
    setFormError(null);
  }

  async function submit(values: SeatSectionFormValues) {
    setFormError(null);

    const currentSeats = editingId
      ? event.seatCount -
        (event.sections.find((section) => section.id === editingId)?.seatCount ?? 0)
      : event.seatCount;

    if (currentSeats + values.rowCount * values.seatsPerRow > MAX_SEATS_PER_EVENT) {
      setFormError(`An event cannot exceed ${MAX_SEATS_PER_EVENT.toLocaleString('en-IN')} seats.`);
      return;
    }

    try {
      const updated = editingId
        ? await updateSeatSection(event.id, editingId, toSeatSectionInput(values))
        : await createSeatSection(event.id, toSeatSectionInput(values));

      onEventChange(updated);
      onNotice(editingId ? 'Section updated.' : 'Section added.');
      closeForm();
    } catch (caught) {
      setFormError(
        caught instanceof ApiError ? caught.message : 'Could not save this section right now.',
      );
    }
  }

  async function remove(section: SeatSectionDetail) {
    if (
      !window.confirm(
        `Delete "${section.name}" and its ${section.seatCount} seats? This cannot be undone.`,
      )
    ) {
      return;
    }

    setBusyId(section.id);
    setFormError(null);

    try {
      const updated = await deleteSeatSection(event.id, section.id);
      onEventChange(updated);
      onNotice('Section deleted.');
      if (editingId === section.id) closeForm();
    } catch (caught) {
      setFormError(
        caught instanceof ApiError ? caught.message : 'Could not delete this section right now.',
      );
    } finally {
      setBusyId(null);
    }
  }

  return (
    <section aria-labelledby="seat-sections">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">03 · Seat sections</p>
          <h2
            id="seat-sections"
            className="mt-2 font-display text-[26px] font-extrabold tracking-[-0.04em] text-ink-950"
          >
            Shape the room.
          </h2>
        </div>
        <div className="flex items-center gap-3">
          <p className="tabular text-[10px] font-medium text-ink-400">
            {event.seatCount.toLocaleString('en-IN')} / 1,000 seats
          </p>
          {!locked ? (
            <Button type="button" size="sm" onClick={openCreate}>
              <Plus size={14} />
              Add section
            </Button>
          ) : null}
        </div>
      </div>

      {locked ? (
        <div className="mt-4 flex items-start gap-3 rounded-xl border border-amber-500/25 bg-amber-100 px-4 py-3">
          <Lock size={14} className="mt-0.5 shrink-0 text-amber-600" />
          <p className="text-[12px] leading-5 text-amber-600">
            Seat layout and pricing are frozen after publishing. Unpublish this event only if you
            intentionally want to change the room.
          </p>
        </div>
      ) : (
        <p className="mt-3 max-w-2xl text-[12px] leading-5 text-ink-500">
          Generate seats by defining rows and seats per row. Row labels run A, B, C… automatically,
          and every seat inherits the section price.
        </p>
      )}

      {formError ? (
        <div
          role="alert"
          className="mt-4 rounded-xl border border-danger-500/25 bg-danger-100 px-4 py-3 text-[12px] leading-5 text-danger-600"
        >
          {formError}
        </div>
      ) : null}

      {formOpen && !locked ? (
        <form
          onSubmit={handleSubmit(submit)}
          className="mt-5 rounded-2xl border border-line bg-surface p-5 shadow-[var(--shadow-card)] sm:p-6"
          noValidate
        >
          <div className="flex items-center justify-between gap-4 border-b border-line pb-3">
            <p className="text-[12px] font-semibold text-ink-700">
              {editingId ? 'Edit section' : 'New section'}
            </p>
            <button
              type="button"
              onClick={closeForm}
              aria-label="Close section form"
              className="flex h-7 w-7 items-center justify-center rounded-full text-ink-500 transition-colors hover:bg-surface-soft hover:text-ink-950"
            >
              <X size={15} />
            </button>
          </div>

          <div className="mt-5 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            <div className="sm:col-span-2 lg:col-span-1">
              <PaperField
                label="Section name"
                placeholder="Floor, Balcony, Front Row…"
                error={errors.name?.message}
                {...register('name')}
              />
            </div>

            <PaperField
              label="Price per seat (₹)"
              type="number"
              min={1}
              step={1}
              error={errors.priceRupees?.message}
              {...register('priceRupees', { valueAsNumber: true })}
            />

            <PaperField
              label="Rows"
              type="number"
              min={1}
              max={50}
              error={errors.rowCount?.message}
              {...register('rowCount', { valueAsNumber: true })}
            />

            <PaperField
              label="Seats per row"
              type="number"
              min={1}
              max={50}
              error={errors.seatsPerRow?.message}
              {...register('seatsPerRow', { valueAsNumber: true })}
            />

            <PaperField
              label="Order"
              type="number"
              min={0}
              max={100}
              hint="Lower numbers appear first."
              error={errors.sortOrder?.message}
              {...register('sortOrder', { valueAsNumber: true })}
            />
          </div>

          <div className="mt-5 flex flex-wrap items-center justify-between gap-4 border-t border-line pt-4">
            <p className="text-[10px] font-medium text-ink-500">
              {requestedSeats > 0
                ? `${requestedSeats.toLocaleString('en-IN')} seats · ${formatMoney(
                    Math.round((Number(watch('priceRupees')) || 0) * 100),
                  )} each`
                : 'Set rows and seats'}
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={closeForm}
                className={buttonStyles({ variant: 'ghost', size: 'sm' })}
              >
                Cancel
              </button>
              <Button type="submit" size="sm" disabled={isSubmitting}>
                <Check size={13} />
                {isSubmitting ? 'Saving…' : editingId ? 'Save section' : 'Add section'}
              </Button>
            </div>
          </div>
        </form>
      ) : null}

      {event.sections.length === 0 ? (
        <div className="mt-5 rounded-2xl border border-dashed border-line-strong bg-surface px-6 py-12 text-center">
          <p className="font-display text-[22px] font-bold tracking-[-0.03em] text-ink-950">
            No seat sections yet.
          </p>
          <p className="mx-auto mt-2 max-w-md text-[12px] leading-5 text-ink-500">
            An event needs at least one section and one seat before it can be published.
          </p>
          {!locked ? (
            <Button type="button" size="sm" className="mt-5" onClick={openCreate}>
              <Plus size={14} />
              Add the first section
            </Button>
          ) : null}
        </div>
      ) : (
        <div className="mt-4 space-y-3">
          {event.sections.map((section, index) => (
            <div
              key={section.id}
              className="grid gap-3 rounded-2xl border border-line bg-surface p-4 shadow-[var(--shadow-card)] sm:grid-cols-[32px_minmax(0,1fr)_auto] sm:items-center sm:p-5"
            >
              <span className="tabular hidden text-[10px] font-semibold text-ink-300 sm:block">
                {String(index + 1).padStart(2, '0')}
              </span>

              <div className="min-w-0">
                <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                  <p className="font-display text-[18px] font-bold tracking-[-0.025em] text-ink-950">
                    {section.name}
                  </p>
                  <p className="text-[10px] text-ink-400">
                    {section.rowCount} rows × {section.seatsPerRow} · {section.seatCount} seats
                  </p>
                </div>
                <p className="tabular mt-1 text-[11px] font-semibold text-ink-600">
                  {formatMoney(section.priceMinor, section.currency)} per seat
                </p>
              </div>

              <div className="flex items-center gap-2 sm:justify-end">
                {!locked ? (
                  <>
                    <button
                      type="button"
                      onClick={() => openEdit(section)}
                      aria-label={`Edit ${section.name}`}
                      className={buttonStyles({ variant: 'secondary', size: 'sm' })}
                    >
                      <Pencil size={12} />
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => void remove(section)}
                      disabled={busyId === section.id}
                      aria-label={`Delete ${section.name}`}
                      className={buttonStyles({ variant: 'ghost', size: 'sm' })}
                    >
                      <Trash2 size={12} />
                      {busyId === section.id ? 'Deleting…' : 'Delete'}
                    </button>
                  </>
                ) : (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-surface-soft px-2.5 py-1 text-[10px] font-medium text-ink-500">
                    <Lock size={11} />
                    Frozen
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
