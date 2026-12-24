import SEO from "../../../components/SEO";
import { storeConfig } from "../../../config/storeConfig";

export default function AuthCard({ title, description, children }) {
  return (
    <div className="mx-auto my-12 max-w-md rounded-lg border border-neutral-200 bg-white p-8 shadow-sm">
      <SEO title={`${title} | ${storeConfig.name}`} description={description} noindex />
      <h1 className="mb-6 text-center text-2xl font-serif font-bold">{title}</h1>
      {children}
    </div>
  );
}
