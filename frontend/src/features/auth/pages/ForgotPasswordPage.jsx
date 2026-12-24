import { useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "react-toastify";
import { storeConfig } from "../../../config/storeConfig";
import useTurnstile from "../../../hooks/useTurnstile";
import { forgotPasswordApi } from "../api/authApi";
import AuthCard from "../components/AuthCard";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [sentTo, setSentTo] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const turnstile = useTurnstile();

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!turnstile.token) {
      toast.error("Please complete the security check.");
      return;
    }
    setSubmitting(true);
    try {
      await forgotPasswordApi({ email: email.trim(), turnstileToken: turnstile.token });
      setSentTo(email.trim());
    } catch (error) {
      toast.error(error.message || "Could not send the reset link");
    } finally {
      turnstile.reset();
      setSubmitting(false);
    }
  };

  return (
    <AuthCard title="Forgot your password?" description={`Get a link to reset your ${storeConfig.name} password.`}>
      {sentTo ? (
        <div role="status" className="space-y-3 text-center text-sm text-neutral-600">
          <p>
            If <strong className="break-words text-neutral-900">{sentTo}</strong> has an account, a reset link is on its way. It works for 15 minutes.
          </p>
          <p>Nothing there? Check your spam folder, or wait two minutes and ask for a new link.</p>
          <button type="button" onClick={() => setSentTo("")} className="cursor-pointer font-semibold text-neutral-900 hover:underline">
            Send it again
          </button>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          <p className="text-center text-sm text-neutral-600">Enter your account&apos;s email address and we&apos;ll send you a link to choose a new password.</p>
          <div>
            <label htmlFor="forgot-email" className="mb-1 block text-sm font-medium">Email Address</label>
            <input
              id="forgot-email"
              type="email"
              name="email"
              autoComplete="email"
              placeholder="you@example.com"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-md border border-neutral-300 px-3 py-2 focus:outline-none focus:ring-1 focus:ring-black"
            />
          </div>
          <div className="flex justify-center py-2">{turnstile.widget}</div>
          <button
            type="submit"
            disabled={submitting}
            className="w-full cursor-pointer rounded-md bg-neutral-900 py-2.5 text-sm font-medium text-white transition hover:bg-neutral-800 disabled:opacity-50"
          >
            {submitting ? "Sending..." : "Send reset link"}
          </button>
        </form>
      )}
      <Link to="/login" className="mt-6 block text-center text-sm text-neutral-600 hover:text-neutral-900 hover:underline">
        Back to sign in
      </Link>
    </AuthCard>
  );
}
