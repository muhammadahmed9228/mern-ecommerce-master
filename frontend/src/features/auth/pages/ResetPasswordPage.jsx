import { useState } from "react";
import { useDispatch } from "react-redux";
import { Link, useNavigate, useParams } from "react-router-dom";
import PasswordInput from "../../../components/PasswordInput";
import { storeConfig } from "../../../config/storeConfig";
import { resetPasswordApi } from "../api/authApi";
import { logoutSuccess } from "../authSlice";
import AuthCard from "../components/AuthCard";

const MIN_LENGTH = 8; // Same as MIN_PASSWORD_LENGTH on the backend

// Where the link in the password reset email leads
export default function ResetPasswordPage() {
  const { token } = useParams();
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const [passwords, setPasswords] = useState({ password: "", confirmation: "" });
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleChange = (e) => {
    setError("");
    setPasswords((current) => ({ ...current, [e.target.name]: e.target.value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (passwords.password !== passwords.confirmation) {
      setError("The two passwords don't match.");
      return;
    }
    setSubmitting(true);
    try {
      await resetPasswordApi(token, passwords.password);
      dispatch(logoutSuccess({ notice: { message: "Your password was changed. Please sign in with your new password." } }));
      navigate("/login", { replace: true });
    } catch (failure) {
      setError(failure.statusCode === 400
        ? "This link has expired or was already used. Please ask for a new one."
        : failure.message || "Your password couldn't be changed. Please try again.");
      setSubmitting(false);
    }
  };

  return (
    <AuthCard title="Choose a new password" description={`Set a new password for your ${storeConfig.name} account.`}>
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label htmlFor="new-password" className="mb-1 block text-sm font-medium">New Password</label>
          <PasswordInput
            id="new-password"
            name="password"
            required
            minLength={MIN_LENGTH}
            placeholder={`At least ${MIN_LENGTH} characters`}
            autoComplete="new-password"
            value={passwords.password}
            onChange={handleChange}
          />
        </div>
        <div>
          <label htmlFor="confirm-password" className="mb-1 block text-sm font-medium">Repeat New Password</label>
          <PasswordInput
            id="confirm-password"
            name="confirmation"
            required
            minLength={MIN_LENGTH}
            placeholder="Enter it once more"
            autoComplete="new-password"
            value={passwords.confirmation}
            onChange={handleChange}
          />
        </div>
        {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
        <button
          type="submit"
          disabled={submitting}
          className="w-full cursor-pointer rounded-md bg-neutral-900 py-2.5 text-sm font-medium text-white transition hover:bg-neutral-800 disabled:opacity-50"
        >
          {submitting ? "Saving..." : "Save new password"}
        </button>
      </form>
      <Link to="/forgot-password" className="mt-6 block text-center text-sm text-neutral-600 hover:text-neutral-900 hover:underline">
        Request a new link
      </Link>
    </AuthCard>
  );
}
