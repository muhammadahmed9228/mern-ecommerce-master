import { useState } from "react";
import logoImg from "../assets/logo.png";
import { Link } from 'react-router-dom';
import CurrencySelector from "../features/currency/components/CurrencySelector";
import { storeConfig } from "../config/storeConfig";
import useFeature from "../features/settings/hooks/useFeature";
import { trackingServices } from "../utils/analytics";
import { reopenConsent } from "../utils/consent";

const { contact, social } = storeConfig;
const socialLinks = Object.entries(social).filter(([, url]) => url);

// Folds away on phones, always open from md up
function FooterSection({ title, isOpen, onToggle, children }) {
  return (
    <div>
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={isOpen}
        className="flex min-h-11 w-full items-center justify-between text-left md:pointer-events-none md:min-h-0"
      >
        <h3 className="site-footer__heading">{title}</h3>
        <span aria-hidden="true" className="md:hidden">{isOpen ? "−" : "+"}</span>
      </button>
      <div className={`text-sm md:mt-4 md:block ${isOpen ? "mt-2" : "hidden"}`}>{children}</div>
    </div>
  );
}

const INFORMATION = [
  { label: "Disclaimer", to: "/disclaimer" },
  { label: "Privacy Policy", to: "/privacy-policy" },
  { label: "Refund Policy", to: "/refund-policy" },
  { label: "Shipping Policy", to: "/shipping-policy" },
  { label: "Terms and Conditions", to: "/terms-and-conditions" },
];

export default function Footer() {
  const [openSection, setOpenSection] = useState(null);
  const journalEnabled = useFeature("blog");
  const menu = [...storeConfig.footerMenu, ...(journalEnabled ? [{ label: "Journal", to: "/journal" }] : [])];

  const toggleSection = (section) => {
    setOpenSection(openSection === section ? null : section);
  };

  return (
    <footer className="site-footer">
      <div className="page-width site-footer__inner">
        <div className="site-footer__columns">
          <div className="site-footer__brand">
            <div className="flex items-center gap-3">
              <img src={logoImg} alt={`${storeConfig.name} logo`} loading="lazy" />
              <span className="site-footer__name">{storeConfig.name}</span>
            </div>
            <p className="site-footer__about">{storeConfig.about}</p>
          </div>

          <FooterSection title="Customer Support" isOpen={openSection === "support"} onToggle={() => toggleSection("support")}>
            <p>Complaints / Need Help / Contact</p>
            <a href={`mailto:${contact.email}`} className="block break-words py-1">{contact.email}</a>
            {contact.phone && <p className="py-1">{contact.phone}</p>}
            {contact.address && (
              <div className="mt-4">
                <h4 className="site-footer__heading">Address</h4>
                <p className="mt-1">{contact.address}</p>
              </div>
            )}
          </FooterSection>

          <FooterSection title="Menu" isOpen={openSection === "menu"} onToggle={() => toggleSection("menu")}>
            <ul>
              {menu.map(({ label, to }) => (
                <li key={to}><Link to={to} className="block py-1.5">{label}</Link></li>
              ))}
            </ul>
            {socialLinks.length > 0 && (
              <div className="mt-4">
                <h4 className="site-footer__heading">Social</h4>
                <div className="mt-1 flex flex-wrap gap-x-4">
                  {socialLinks.map(([network, url]) => (
                    <a key={network} href={url} target="_blank" rel="noreferrer" className="py-1.5 capitalize">
                      {network}
                    </a>
                  ))}
                </div>
              </div>
            )}
          </FooterSection>

          <FooterSection title="Information" isOpen={openSection === "info"} onToggle={() => toggleSection("info")}>
            <ul>
              {INFORMATION.map(({ label, to }) => (
                <li key={to}><Link to={to} className="block py-1.5">{label}</Link></li>
              ))}
              {trackingServices.length > 0 && (
                <li><button type="button" onClick={reopenConsent} className="py-1.5">Cookie choices</button></li>
              )}
            </ul>
          </FooterSection>
        </div>

        {/* Only shown by the Enterprise preset */}
        <p aria-hidden="true" className="site-footer__wordmark" style={{ "--name-length": storeConfig.name.length }}>
          {storeConfig.name}
        </p>

        <div className="site-footer__base">
          <p>© {new Date().getFullYear()} {storeConfig.name}. All rights reserved.</p>
          <CurrencySelector showLabel />
        </div>
      </div>
    </footer>
  );
}
