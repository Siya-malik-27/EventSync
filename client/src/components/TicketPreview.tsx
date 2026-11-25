export function TicketPreview() {
  return (
    <div className="relative w-full max-w-[390px] rotate-[2.5deg] transition-transform duration-500 hover:rotate-0">
      <div className="absolute -inset-4 -z-10 bg-coral-500/10 blur-2xl" />
      <div className="border border-ink-950/10 bg-ivory-100 p-6 text-ink-950 shadow-[0_35px_90px_rgba(0,0,0,0.5)]">
        <div className="flex items-start justify-between border-b border-ink-950/15 pb-4">
          <div>
            <p className="font-mono text-[9px] uppercase tracking-[0.24em] text-ink-950/55">
              Ticket preview
            </p>
            <p className="mt-2 font-display text-2xl leading-none">Midnight / FM</p>
          </div>
          <span className="bg-coral-500 px-2 py-1 font-mono text-[9px] font-bold uppercase tracking-[0.16em] text-ink-950">
            Admit one
          </span>
        </div>

        <div className="grid grid-cols-3 gap-4 py-5">
          <div>
            <p className="font-mono text-[8px] uppercase tracking-[0.18em] text-ink-950/45">Date</p>
            <p className="mt-1 font-mono text-[12px] font-semibold">24 AUG</p>
          </div>
          <div>
            <p className="font-mono text-[8px] uppercase tracking-[0.18em] text-ink-950/45">Doors</p>
            <p className="mt-1 font-mono text-[12px] font-semibold">19:30</p>
          </div>
          <div>
            <p className="font-mono text-[8px] uppercase tracking-[0.18em] text-ink-950/45">Seat</p>
            <p className="mt-1 font-mono text-[12px] font-semibold">FLOOR A-12</p>
          </div>
        </div>

        <div className="ticket-cutouts my-1 border-y border-dashed border-ink-950/25 py-5">
          <div className="flex items-center gap-5">
            <div className="qr-fabric h-24 w-24 shrink-0 border border-ink-950/20" />
            <div>
              <p className="font-mono text-[9px] uppercase tracking-[0.18em] text-ink-950/50">
                Entry code
              </p>
              <p className="mt-2 font-mono text-[11px] font-semibold tracking-[0.16em]">
                ES-84K2-9QRT
              </p>
              <p className="mt-3 max-w-[170px] text-[10px] leading-4 text-ink-950/55">
                Server-verified at the door, not just drawn on a screen.
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between pt-4">
          <span className="font-mono text-[8px] uppercase tracking-[0.2em] text-ink-950/45">
            EventSync entry
          </span>
          <span className="font-mono text-[8px] uppercase tracking-[0.2em] text-ink-950/45">
            Test mode
          </span>
        </div>
      </div>
    </div>
  );
}
