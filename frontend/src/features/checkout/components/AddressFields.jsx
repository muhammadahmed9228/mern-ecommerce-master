import { storeConfig } from "../../../config/storeConfig";
import CheckoutField from "./CheckoutField";

const COUNTRIES = [storeConfig.market.country];

// Used for the delivery and the billing address. `names` are the fields' names
// in the checkout form, and `group` tells browsers which saved address to fill in.
export default function AddressFields({ group, names, values, onChange, phoneRequired = false }) {
  const bind = (field, autoComplete) => ({
    name: names[field],
    value: values[field],
    onChange,
    autoComplete: `${group} ${autoComplete}`,
  });

  return (
    <div className="space-y-4">
      <CheckoutField label="Country" options={COUNTRIES} {...bind("country", "country-name")} />
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <CheckoutField label="First name" optional {...bind("firstName", "given-name")} />
        <CheckoutField label="Last name" {...bind("lastName", "family-name")} />
      </div>
      <CheckoutField label="Address" required {...bind("address", "address-line1")} />
      <CheckoutField label="Apartment, suite, etc." optional {...bind("apartment", "address-line2")} />
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <CheckoutField label="City" required {...bind("city", "address-level2")} />
        <CheckoutField label="Postal code" optional {...bind("postalCode", "postal-code")} />
      </div>
      <CheckoutField label="Phone" type="tel" required={phoneRequired} optional={!phoneRequired} {...bind("phone", "tel")} />
    </div>
  );
}
