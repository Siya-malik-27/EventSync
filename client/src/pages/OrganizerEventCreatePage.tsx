import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import type { CreateEventInput } from '@eventsync/shared';
import { EventForm } from '../features/events/EventForm';
import { OrganizerLayout } from '../features/events/OrganizerLayout';
import { createOrganizerEvent } from '../features/events/event-api';
import { ApiError } from '../lib/api';

export function OrganizerEventCreatePage() {
  const navigate = useNavigate();
  const [serverError, setServerError] = useState<string | null>(null);

  async function handleSubmit(input: CreateEventInput) {
    setServerError(null);

    try {
      await createOrganizerEvent(input);
      navigate('/organizer/events', { replace: true, state: { created: true } });
    } catch (error) {
      setServerError(
        error instanceof ApiError ? error.message : 'Could not create this draft right now.',
      );
    }
  }

  return (
    <OrganizerLayout
      eyebrow="New draft"
      backTo="/organizer/events"
      backLabel="All events"
      title={
        <>
          Start with a room
          <br />
          <span className="italic text-coral-600">worth filling.</span>
        </>
      }
      description="A draft can stay unfinished. Add the story and logistics now, then shape the seat sections and publish when everything is ready."
    >
      <EventForm
        submitLabel="Save draft"
        submittingLabel="Saving draft…"
        cancelHref="/organizer/events"
        onSubmit={handleSubmit}
        serverError={serverError}
      />
    </OrganizerLayout>
  );
}
