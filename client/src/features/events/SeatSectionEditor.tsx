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
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-ink-950/15 pb-3">
        <div>
          <p className="font-mono text-[9px] font-semibold uppercase tracking-[0.2em] text-coral-600">
            03 · Seat sections
          </p>
          <h2 className="mt-2 font-display text-3xl tracking-[-0.03em]">Shape the room.</h2>
        </div>
        <div className="flex items-center gap-4">
          <p className="font-mono text-[8px] uppercase tracking-[0.14em] text-ink-950/45">
            {event.seatCount.toLocaleString('en-IN')} / 1,000 seats
          </p>
          {!locked ? (
            <Button type="button" variant="paper" size="sm" onClick={openCreate}>
              <Plus size={14} />
              Add section
            </Button>
          ) : null}
        </div>
      </div>

      {locked ? (
        <div className="mt-5 flex items-start gap-3 border border-amber-500/40 bg-amber-500/10 px-4 py-3">
          <Lock size={14} className="mt-0.5 shrink-0 text-ink-950/60" />
          <p className="text-[12px] leading-5 text-ink-950/70">
            Seat layout and pricing are frozen after publishing. Unpublish this event only if you
            intentionally want to change the room.
          </p>
        </div>
      ) : (
        <p className="mt-4 max-w-2xl text-[12px] leading-5 text-ink-950/55">
          Generate seats by defining rows and seats per row. Row labels run A, B, C… automatically,
          and every seat inherits the section price.
        </p>
      )}

      {formError ? (
        <div
          role="alert"
          className="mt-5 border-l-2 border-danger-400 bg-danger-400/10 px-4 py-3 text-[12px] leading-5 text-coral-600"
        >
          {formError}
        </div>
      ) : null}

      {formOpen && !locked ? (
        <form
          onSubmit={handleSubmit(submit)}
          className="mt-6 border border-ink-950/20 bg-white/30 p-5 sm:p-6"
          noValidate
        >
          <div className="flex items-center justify-between gap-4">
            <p className="font-mono text-[9px] font-semibold uppercase tracking-[0.18em] text-ink-950/60">
              {editingId ? 'Edit section' : 'New section'}
            </p>
            <button
              type="button"
              onClick={closeForm}
              aria-label="Close section form"
              className="p-1 text-ink-950/50 transition-colors hover:text-ink-950"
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

          <div className="mt-5 flex flex-wrap items-center justify-between gap-4 border-t border-ink-950/10 pt-4">
            <p className="font-mono text-[8px] uppercase tracking-[0.14em] text-ink-950/50">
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
                className={buttonStyles({ variant: 'paperGhost', size: 'sm' })}
              >
                Cancel
              </button>
              <Button type="submit" variant="paper" size="sm" disabled={isSubmitting}>
                <Check size={13} />
                {isSubmitting ? 'Saving…' : editingId ? 'Save section' : 'Add section'}
              </Button>
            </div>
          </div>
        </form>
      ) : null}

      {event.sections.length === 0 ? (
        <div className="mt-6 border border-dashed border-ink-950/20 px-6 py-12 text-center">
          <p className="font-display text-2xl tracking-[-0.02em]">No seat sections yet.</p>
          <p className="mx-auto mt-2 max-w-md text-[12px] leading-5 text-ink-950/55">
            An event needs at least one section and one seat before it can be published.
          </p>
          {!locked ? (
            <Button type="button" variant="paper" size="sm" className="mt-5" onClick={openCreate}>
              <Plus size={14} />
              Add the first section
            </Button>
          ) : null}
        </div>
      ) : (
        <div className="mt-4 divide-y divide-ink-950/10 border-y border-ink-950/10">
          {event.sections.map((section, index) => (
            <div
              key={section.id}
              className="grid gap-4 py-4 sm:grid-cols-[36px_1fr_auto] sm:items-center"
            >
              <span className="font-mono text-[9px] tabular-nums text-ink-950/35">
                {String(index + 1).padStart(2, '0')}
              </span>

              <div className="min-w-0">
                <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
                  <p className="font-display text-2xl tracking-[-0.02em]">{section.name}</p>
                  <p className="font-mono text-[8px] uppercase tracking-[0.14em] text-ink-950/45">
                    {section.rowCount} rows × {section.seatsPerRow} · {section.seatCount} seats
                  </p>
                </div>
                <p className="mt-1 font-mono text-[11px] font-semibold tracking-[0.04em] text-ink-950/70">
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
                      className={buttonStyles({ variant: 'paperOutline', size: 'sm' })}
                    >
                      <Pencil size={12} />
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => void remove(section)}
                      disabled={busyId === section.id}
                      aria-label={`Delete ${section.name}`}
                      className={buttonStyles({ variant: 'paperGhost', size: 'sm' })}
                    >
                      <Trash2 size={12} />
                      {busyId === section.id ? 'Deleting…' : 'Delete'}
                    </button>
                  </>
                ) : (
                  <span className="inline-flex items-center gap-1.5 font-mono text-[8px] uppercase tracking-[0.14em] text-ink-950/40">
                    <Lock size={11} />
                    Frozen
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
