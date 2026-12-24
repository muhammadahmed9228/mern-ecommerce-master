import { Fragment } from "react";
import { Link } from "react-router-dom";
import SEO from "../../../components/SEO";
import { storeConfig } from "../../../config/storeConfig";

const { email, phone, whatsapp } = storeConfig.contact;

const ContactDetails = () => (
  <>
    <a href={`mailto:${email}`} className="font-medium text-brand-primary underline hover:text-brand-dark">
      {email}
    </a>
    {whatsapp && <> or message us directly on WhatsApp ({phone || `+${whatsapp}`})</>}
  </>
);

// Renders the small inline markup used in config/policies.js.
const RichText = ({ children }) =>
  children.split(/(\*\*.+?\*\*|\{contact\})/).map((part, index) => {
    if (part === "{contact}") return <ContactDetails key={index} />;
    if (part.startsWith("**")) return <strong key={index} className="text-brand-dark">{part.slice(2, -2)}</strong>;
    return <Fragment key={index}>{part}</Fragment>;
  });

export default function PolicyPage({ policy }) {
  return (
    <div className="mx-auto max-w-4xl px-4 py-10 md:py-16">
      <SEO {...policy.seo} canonicalPath={policy.path} />
      {/* Breadcrumb Navigation */}
      <nav aria-label="Breadcrumb" className="mb-6 flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.18em] text-neutral-500">
        <Link to="/" className="transition hover:text-brand-primary">Home</Link>
        <span aria-hidden="true" className="text-brand-secondary">/</span>
        <span className="text-brand-primary">{policy.title}</span>
      </nav>

      {/* Header */}
      <div className="mb-10 border-b border-brand-secondary pb-6">
        <p className="mb-2 text-[10px] font-semibold uppercase tracking-[0.3em] text-brand-primary">
          {policy.eyebrow}
        </p>
        <h1 className="text-3xl font-medium text-brand-dark md:text-5xl font-serif">
          {policy.title}
        </h1>
        {policy.lastUpdated && (
          <p className="mt-3 text-xs text-neutral-500">Last Updated: {policy.lastUpdated}</p>
        )}
      </div>

      {/* Content */}
      <div className="space-y-8 text-sm leading-relaxed text-neutral-700 md:text-base">
        {policy.sections.map((section, index) => (
          <section key={section.heading} className="space-y-3">
            <h2 className="text-xl font-medium text-brand-dark md:text-2xl font-serif">
              {index + 1}. {section.heading}
            </h2>
            {section.body.map((paragraph) => (
              <p key={paragraph}><RichText>{paragraph}</RichText></p>
            ))}
            {section.list && (
              <ul className="list-disc space-y-2 pl-6 text-neutral-600">
                {section.list.map((item) => (
                  <li key={item}><RichText>{item}</RichText></li>
                ))}
              </ul>
            )}
          </section>
        ))}
      </div>
    </div>
  );
}
