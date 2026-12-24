import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import SEO from "../../../components/SEO";
import { storeConfig } from "../../../config/storeConfig";
import { unsubscribeFromRemindersApi } from "../api/abandonedCartApi";

const BUTTON = "mt-8 inline-block cursor-pointer bg-brand-dark px-8 py-3.5 text-sm font-medium text-white transition-colors hover:bg-brand-primary disabled:cursor-wait disabled:opacity-50";

const MESSAGES = {
  ask: { title: "Stop cart reminders?", text: `${storeConfig.name} won't email you about items left in your cart. You'll still get emails about your orders.` },
  done: { title: "You're unsubscribed", text: "We won't send you any more cart reminders." },
  expired: { title: "This link no longer works", text: `It may be too old. Write to ${storeConfig.contact.email} and we'll take you off the list.` },
  failed: { title: "That didn't work", text: "Check your connection and try again." },
};

// Where the unsubscribe link in the reminder email leads. It asks first, since
// some email programs open every link in a message by themselves.
export default function UnsubscribePage() {
  const { token } = useParams();
  const [step, setStep] = useState("ask"); // A key of MESSAGES
  const [isSaving, setIsSaving] = useState(false);

  const handleUnsubscribe = async () => {
    setIsSaving(true);
    try {
      await unsubscribeFromRemindersApi(token);
      setStep("done");
    } catch (error) {
      setStep(error.statusCode === 404 ? "expired" : "failed");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-lg px-2 py-20 text-center md:py-28">
      <SEO title={`Unsubscribe | ${storeConfig.name}`} description={`Stop cart reminder emails from ${storeConfig.name}.`} noindex />
      <div aria-live="polite">
        <h1 className="text-3xl font-serif text-brand-dark">{MESSAGES[step].title}</h1>
        <p className="mt-3 text-neutral-600">{MESSAGES[step].text}</p>
      </div>
      {step === "ask" || step === "failed" ? (
        <button type="button" onClick={handleUnsubscribe} disabled={isSaving} className={BUTTON}>
          {isSaving ? "Unsubscribing..." : step === "failed" ? "Try again" : "Unsubscribe"}
        </button>
      ) : (
        <Link to="/products" className={BUTTON}>Browse the shop</Link>
      )}
    </div>
  );
}
