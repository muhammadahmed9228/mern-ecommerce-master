import { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { toast } from "react-toastify";
import { registerApi } from "../api/authApi";
import PasswordInput from "../../../components/PasswordInput";
import SEO from "../../../components/SEO";
import useTurnstile from "../../../hooks/useTurnstile";
import { pageSeo } from "../../../config/seo";

export default function RegisterPage() {
  const [formData, setFormData] = useState({ name: "", email: "", password: "", phone: "" });
  const [submitting, setSubmitting] = useState(false);
  const turnstile = useTurnstile();
  const navigate = useNavigate();

  const handleChange = (e) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    
    if (!turnstile.token) {
      toast.error("Please complete the security check.");
      return;
    }
    
    setSubmitting(true);
    try {
      const response = await registerApi({ ...formData, turnstileToken: turnstile.token });
      toast.success(response.message || "Account created. Please verify your email.");
      navigate("/login");
    } catch (error) {
      turnstile.reset();
      toast.error(error.message || "Registration failed");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-md mx-auto my-12 bg-white p-8 rounded-lg shadow-sm border border-neutral-200">
      <SEO {...pageSeo.register} noindex />
      <h2 className="text-2xl font-serif font-bold text-center mb-6">Create Account</h2>
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label htmlFor="register-name" className="block text-sm font-medium mb-1">Full Name</label>
          <input
            id="register-name"
            type="text"
            autoComplete="name"
            name="name"
            required
            value={formData.name}
            onChange={handleChange}
            className="w-full px-3 py-2 border border-neutral-300 rounded-md focus:outline-none focus:ring-1 focus:ring-black"
          />
        </div>
        <div>
          <label htmlFor="register-email" className="block text-sm font-medium mb-1">Email Address</label>
          <input
            id="register-email"
            type="email"
            autoComplete="email"
            name="email"
            required
            value={formData.email}
            onChange={handleChange}
            className="w-full px-3 py-2 border border-neutral-300 rounded-md focus:outline-none focus:ring-1 focus:ring-black"
          />
        </div>
        <div>
          <label htmlFor="register-phone" className="block text-sm font-medium mb-1">Phone Number (Optional)</label>
          <input
            id="register-phone"
            type="tel"
            autoComplete="tel"
            name="phone"
            value={formData.phone}
            onChange={handleChange}
            className="w-full px-3 py-2 border border-neutral-300 rounded-md focus:outline-none focus:ring-1 focus:ring-black"
          />
        </div>
        <div>
          <label htmlFor="register-password" className="block text-sm font-medium mb-1">Password</label>
          <PasswordInput
            id="register-password"
            name="password"
            required
            minLength={8}
            placeholder="Enter password"
            autoComplete="new-password"
            value={formData.password}
            onChange={handleChange}
          />
        </div>
        
        <div className="py-2 flex justify-center">
          {turnstile.widget}
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="w-full bg-neutral-900 text-white py-2.5 rounded-md hover:bg-neutral-800 transition font-medium text-sm disabled:opacity-50"
        >
          {submitting ? "Creating Account..." : "Register"}
        </button>
      </form>
      <p className="mt-4 text-center text-sm text-neutral-600">
        Already have an account?{" "}
        <Link to="/login" className="font-semibold text-neutral-900 hover:underline">
          Sign In
        </Link>
      </p>
      <Link
        to="/"
        className="block text-center text-sm text-neutral-600 hover:text-neutral-900 hover:underline mt-6"
      >
        Back to home
      </Link>
    </div>
  );
}
