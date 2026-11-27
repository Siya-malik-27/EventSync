export function TicketPreview() {
  return (
    <div className="relative w-full max-w-[390px] rotate-[2.5deg] transition-transform duration-500 hover:rotate-0">
      <div className="absolute -inset-4 -z-10 bg-sun-400/20 blur-2xl" />
      <div className="rounded-2xl border border-line bg-surface p-6 text-ink-950 shadow-[var(--shadow-float)]">
        <div className="flex items-start justify-between border-b border-line pb-4">
          <div>
            <p className="text-[10px] font-semibold text-ink-400">Ticket preview</p>
            <p className="mt-1.5 font-display text-[24px] font-extrabold leading-none tracking-[-0.03em]">
              Midnight / FM
            </p>
          </div>
          <span className="rounded-full bg-sun-400 px-2.5 py-1 text-[9px] font-bold text-ember-950">
            Admit one
          </span>
        </div>

        <div className="grid grid-cols-3 gap-4 py-5">
          <div>
            <p className="text-[9px] font-medium text-ink-400">Date</p>
            <p className="mt-1 text-[12px] font-semibold text-ink-900">24 Aug</p>
          </div>
          <div>
            <p className="text-[9px] font-medium text-ink-400">Doors</p>
            <p className="mt-1 text-[12px] font-semibold text-ink-900">19:30</p>
          </div>
          <div>
            <p className="text-[9px] font-medium text-ink-400">Seat</p>
            <p className="mt-1 text-[12px] font-semibold text-ink-900">Floor A-12</p>
          </div>
        </div>

        <div className="ticket-cutouts my-1 border-y border-dashed border-line-strong py-5">
          <div className="flex items-center gap-5">
            <div className="qr-fabric h-24 w-24 shrink-0 rounded-lg border border-line" />
            <div>
              <p className="text-[10px] font-semibold text-ink-400">Entry code</p>
              <p className="tabular mt-1.5 text-[11px] font-semibold text-ink-900">ES-84K2-9QRT</p>
              <p className="mt-2.5 max-w-[170px] text-[10px] leading-4 text-ink-500">
                Server-verified at the door, not just drawn on a screen.
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between pt-4">
          <span className="text-[9px] text-ink-400">EventSync entry</span>
          <span className="text-[9px] text-ink-400">Test mode</span>
        </div>
      </div>
    </div>
  );
}
