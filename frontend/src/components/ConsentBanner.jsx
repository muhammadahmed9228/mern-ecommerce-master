import { useSyncExternalStore } from "react";
import { Link } from "react-router-dom";
import { stopAnalytics, trackingServices } from "../utils/analytics";
import { setConsent, shouldAskConsent, subscribeToConsent } from "../utils/consent";

const BUTTON = "flex-1 cursor-pointer border border-brand-dark px-5 py-2.5 text-sm font-medium text-brand-dark transition-colors hover:bg-brand-dark hover:text-white";

// Shown only if the store uses tracking. It never blocks the page: nothing is
// tracked while it is open for the first time.
export default function ConsentBanner() {
  const isOpen = useSyncExternalStore(subscribeToConsent, shouldAskConsent);
  if (!trackingServices.length || !isOpen) return null;

  const handleDecline = () => {
    setConsent("declined");
    stopAnalytics();
  };

  return (
    // Above the floating buttons, below the cart drawer (z-10000)
    <section aria-labelledby="consent-title" className="fixed inset-x-3 bottom-[calc(0.75rem+var(--bottom-bar,0px))] z-[9999] border border-brand-secondary bg-brand-background p-5 shadow-[0_12px_40px_rgb(0_0_0/0.16)] sm:inset-x-auto sm:left-6 sm:bottom-[calc(1.5rem+var(--bottom-bar,0px))] sm:w-[26rem] sm:p-6">
      <h2 id="consent-title" className="font-serif text-xl font-medium text-brand-dark">Can we use tracking cookies?</h2>
      <p className="mt-2 text-sm leading-relaxed text-neutral-700">
        {trackingServices.join(" and ")} would show us which pages and ads bring people here. The shop works the same if you decline. <Link to="/privacy-policy" className="underline underline-offset-4 hover:text-brand-primary">Privacy policy</Link>
      </p>
      <div className="mt-5 flex gap-3">
        <button type="button" onClick={handleDecline} className={BUTTON}>Decline</button>
        <button type="button" onClick={() => setConsent("accepted")} className={BUTTON}>Accept</button>
      </div>
    </section>
  );
}
