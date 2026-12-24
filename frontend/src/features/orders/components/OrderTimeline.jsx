const formatDate = (value) =>
  new Date(value).toLocaleString(undefined, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

function Marker({ state }) {
  if (state === "upcoming") {
    return <span className="block h-6 w-6 rounded-full border border-brand-secondary bg-brand-background" />;
  }
  return (
    <span className={`flex h-6 w-6 items-center justify-center rounded-full text-white ${state === "cancelled" ? "bg-red-800" : "bg-brand-dark"} ${state === "current" ? "ring-4 ring-brand-secondary/60" : ""}`}>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" className="h-3.5 w-3.5" aria-hidden="true">
        <path d={state === "cancelled" ? "m7 7 10 10M17 7 7 17" : "m5 12.5 4.5 4.5L19 7.5"} />
      </svg>
    </span>
  );
}

const STATE_LABELS = { done: "Completed", current: "Current step", upcoming: "Not reached yet", cancelled: "Cancelled" };

// Vertical on phones, horizontal from md up
export default function OrderTimeline({ order }) {
  const isCancelled = order.status === "Cancelled";
  const reached = order.timeline.filter((step) => step.reached);

  // A cancelled order has no upcoming steps, only how far it got
  const steps = isCancelled
    ? [...reached.map((step) => ({ ...step, state: "done" })), { step: "Cancelled", at: order.cancelledAt, state: "cancelled" }]
    : order.timeline.map((step, index) => ({
        ...step,
        state: !step.reached ? "upcoming" : index === reached.length - 1 ? "current" : "done",
      }));

  return (
    <ol className="flex flex-col md:flex-row">
      {steps.map(({ step, at, state }, index) => {
        const next = steps[index + 1];
        return (
          <li key={step} aria-current={state === "current" ? "step" : undefined} className="relative flex flex-1 gap-4 pb-8 last:pb-0 md:block md:pb-0 md:pr-4">
            {next && (
              <span
                aria-hidden="true"
                className={`absolute left-3 top-6 bottom-0 w-px -translate-x-1/2 md:bottom-auto md:left-6 md:right-0 md:top-3 md:h-px md:w-auto md:translate-x-0 ${next.state === "upcoming" ? "bg-brand-secondary" : "bg-brand-dark"}`}
              />
            )}
            <div className="relative z-10 w-6 shrink-0"><Marker state={state} /></div>
            <div className="md:mt-4">
              <p className={`text-sm ${state === "upcoming" ? "text-neutral-500" : "font-medium text-brand-dark"}`}>
                {step}
                <span className="sr-only">: {STATE_LABELS[state]}</span>
              </p>
              {at && <time dateTime={at} className="mt-0.5 block text-xs tabular-nums text-neutral-600">{formatDate(at)}</time>}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
