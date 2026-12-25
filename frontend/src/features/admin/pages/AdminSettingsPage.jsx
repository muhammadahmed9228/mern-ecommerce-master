import { useEffect, useState } from "react";
import { useDispatch } from "react-redux";
import { toast } from "react-toastify";
import { storeConfig } from "../../../config/storeConfig";
import { formatPrice } from "../../../utils/formatPrice";
import { setSettings } from "../../settings/settingsSlice";
import { getAdminSettingsApi, updateSettingsApi } from "../api/adminApi";
import AmountField from "../components/AmountField";
import CurrencyRateSettings from "../components/CurrencyRateSettings";
import FreeGiftSettings from "../components/FreeGiftSettings";
import { areRatesValid, getChangedRates, toRateForm } from "../currencyRates";
import { featureDetails, planLabels } from "../featureDetails";
import { getGiftErrors } from "../freeGiftForm";

const toForm = (settings) => ({
  threshold: String(settings.freeShippingThreshold),
  bankDiscount: String(settings.bankTransferDiscount),
  features: settings.features,
  rates: toRateForm(settings.currencyRates),
  gift: {
    enabled: settings.freeGiftRule.enabled,
    minCartAmount: String(settings.freeGiftRule.minCartAmount),
    maxQuantityPerOrder: String(settings.freeGiftRule.maxQuantityPerOrder),
    product: settings.giftProduct,
  },
});

const toGiftRule = ({ enabled, minCartAmount, maxQuantityPerOrder, product }) => ({
  enabled,
  minCartAmount: Number(minCartAmount),
  maxQuantityPerOrder: Number(maxQuantityPerOrder),
  giftProductId: product?._id || null,
});

// Returns null for anything that isn't a number of 0 or more
const parseAmount = (value) => {
  const amount = value.trim() === "" ? NaN : Number(value);
  return Number.isFinite(amount) && amount >= 0 ? amount : null;
};

// Sends only what changed, so two admins don't undo each other's edits
const getChanges = (form, settings) => {
  const changes = {};
  const threshold = parseAmount(form.threshold);
  if (threshold !== settings.freeShippingThreshold) changes.freeShippingThreshold = threshold;
  const bankDiscount = parseAmount(form.bankDiscount);
  if (bankDiscount !== settings.bankTransferDiscount) changes.bankTransferDiscount = bankDiscount;

  const giftRule = toGiftRule(form.gift);
  const savedGiftRule = toGiftRule(toForm(settings).gift);
  if (Object.keys(giftRule).some((name) => giftRule[name] !== savedGiftRule[name])) changes.freeGiftRule = giftRule;

  const rates = getChangedRates(form.rates, settings.currencyRates);
  if (Object.keys(rates).length) changes.currencyRates = rates;

  const features = Object.entries(form.features).filter(([name, on]) => on !== settings.features[name]);
  if (features.length) changes.features = Object.fromEntries(features);
  return changes;
};

function FeatureRow({ feature, checked, onChange }) {
  const { label = feature.name, description } = featureDetails[feature.name] || {};
  const lockReason = !feature.inPlan
    ? `Requires ${planLabels[feature.plan]} plan`
    : !feature.built
      ? "Not available yet"
      : null;
  const id = `feature-${feature.name}`;

  return (
    <li className="flex items-center justify-between gap-6 py-4">
      <div className="min-w-0">
        <label htmlFor={id} className={`font-medium ${lockReason ? "text-neutral-500" : "cursor-pointer text-brand-dark"}`}>{label}</label>
        <p id={`${id}-info`} className="mt-0.5 text-sm text-neutral-600">
          {description}
          {lockReason && <span className="block font-medium sm:hidden">{lockReason}</span>}
          {!lockReason && feature.needsSetup && <span className="block text-amber-900">Has no effect yet: its keys are missing on the server.</span>}
        </p>
      </div>
      <div className="flex shrink-0 items-center gap-4">
        {lockReason && <span className="hidden text-sm text-neutral-600 sm:inline">{lockReason}</span>}
        <span className="relative inline-flex h-6 w-11">
          <input
            id={id}
            type="checkbox"
            role="switch"
            checked={checked}
            disabled={Boolean(lockReason)}
            onChange={(event) => onChange(event.target.checked)}
            aria-describedby={`${id}-info`}
            className="peer absolute inset-0 z-10 h-full w-full cursor-pointer opacity-0 disabled:cursor-not-allowed"
          />
          <span className="h-full w-full rounded-full bg-neutral-400 transition-colors peer-checked:bg-brand-dark peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-brand-primary peer-disabled:bg-neutral-200" />
          <span className="absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-white shadow-sm transition-transform peer-checked:translate-x-5" />
        </span>
      </div>
    </li>
  );
}

export default function AdminSettingsPage() {
  const dispatch = useDispatch();
  const [settings, setSaved] = useState(null);
  const [form, setForm] = useState(null);
  const [hasError, setHasError] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    getAdminSettingsApi()
      .then(({ data }) => {
        if (!active) return;
        setSaved(data);
        setForm(toForm(data));
      })
      .catch(() => {
        if (active) setHasError(true);
      });
    return () => {
      active = false;
    };
  }, []);

  if (hasError) return <p className="py-10 text-neutral-700">Settings couldn't be loaded. Refresh the page to try again.</p>;
  if (!form) return <div className="py-10 text-center">Loading settings...</div>;

  const threshold = parseAmount(form.threshold);
  const bankDiscount = parseAmount(form.bankDiscount);
  const changes = getChanges(form, settings);
  const hasChanges = Object.keys(changes).length > 0;
  const isValid = threshold !== null && bankDiscount !== null && Object.keys(getGiftErrors(form.gift)).length === 0 && areRatesValid(form.rates);

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (!isValid) return;
    setSaving(true);
    try {
      const { data } = await updateSettingsApi(changes);
      const saved = { ...settings, ...data };
      setSaved(saved);
      setForm(toForm(saved));
      dispatch(setSettings(data)); // Updates the admin menu and storefront in this tab
      toast.success("Settings saved");
    } catch (error) {
      toast.error(error.message || "Failed to save settings");
    } finally {
      setSaving(false);
    }
  };

  // Usable features first, then the ones this store can't switch on
  const isUsable = (feature) => feature.inPlan && feature.built;
  const features = [...settings.featureCatalog].sort((a, b) => isUsable(b) - isUsable(a));

  return (
    <form onSubmit={handleSubmit} className="max-w-3xl space-y-6">
      <h1 className="text-2xl font-serif font-bold text-brand-dark">Settings</h1>

      <section className="rounded-lg border border-brand-secondary bg-white p-5 sm:p-6">
        <h2 className="text-xl font-bold text-brand-dark">Free delivery</h2>
        <AmountField
          id="threshold"
          label="Orders from"
          value={form.threshold}
          onChange={(value) => setForm({ ...form, threshold: value })}
          isValid={threshold !== null}
          help={threshold === 0
            ? "Free delivery is off. Every order pays for delivery."
            : `Delivery is free when the cart reaches ${formatPrice(threshold)}. Enter 0 to turn this off.`}
        />
      </section>

      <section className="rounded-lg border border-brand-secondary bg-white p-5 sm:p-6">
        <h2 className="text-xl font-bold text-brand-dark">Bank transfer discount</h2>
        <AmountField
          id="bank-discount"
          label="Amount off each order"
          value={form.bankDiscount}
          onChange={(value) => setForm({ ...form, bankDiscount: value })}
          isValid={bankDiscount !== null}
          help={bankDiscount === 0
            ? "Bank transfers cost the same as cash on delivery."
            : `Customers who pay by bank transfer get ${formatPrice(bankDiscount)} off. Enter 0 to turn this off.`}
        />
        {!storeConfig.bankTransfer.accountNumber && (
          <p className="mt-2 text-sm text-neutral-600">Bank transfer isn't offered at checkout yet: the storefront has no account number set.</p>
        )}
      </section>

      <FreeGiftSettings gift={form.gift} onChange={(gift) => setForm({ ...form, gift })} />

      {(form.features.multiCurrency || !areRatesValid(form.rates)) && <CurrencyRateSettings rates={form.rates} onChange={(rates) => setForm({ ...form, rates })} />}

      <section className="rounded-lg border border-brand-secondary bg-white p-5 sm:p-6">
        <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
          <h2 className="text-xl font-bold text-brand-dark">Features</h2>
          <p className="text-sm text-neutral-600">Your plan: <span className="font-medium text-brand-dark">{planLabels[settings.plan]}</span></p>
        </div>
        <ul className="mt-2 divide-y divide-neutral-200">
          {features.map((feature) => (
            <FeatureRow
              key={feature.name}
              feature={feature}
              checked={form.features[feature.name] === true}
              onChange={(on) => setForm({ ...form, features: { ...form.features, [feature.name]: on } })}
            />
          ))}
        </ul>
      </section>

      <div className="sticky bottom-0 flex items-center gap-3 border-t border-brand-secondary bg-brand-background py-4">
        <button type="submit" disabled={!hasChanges || !isValid || saving} className="cursor-pointer bg-brand-dark px-6 py-2.5 text-sm font-medium text-white transition hover:bg-brand-primary disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-brand-dark">
          {saving ? "Saving..." : "Save changes"}
        </button>
        {hasChanges && !saving && (
          <button type="button" onClick={() => setForm(toForm(settings))} className="cursor-pointer px-3 py-2.5 text-sm text-neutral-700 hover:text-brand-dark">
            Discard
          </button>
        )}
      </div>
    </form>
  );
}
