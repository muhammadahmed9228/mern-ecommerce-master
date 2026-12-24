import { useState } from "react";
import logoImg from "../assets/logo.png";
import { Link } from 'react-router-dom';
import CurrencySelector from "../features/currency/components/CurrencySelector";
import { storeConfig } from "../config/storeConfig";
import { trackingServices } from "../utils/analytics";
import { reopenConsent } from "../utils/consent";

const { contact, social } = storeConfig;
const socialLinks = Object.entries(social).filter(([, url]) => url);

export default function Footer() {
  const [openSection, setOpenSection] = useState(null);

  const toggleSection = (section) => {
    setOpenSection(openSection === section ? null : section);
  };

  return (
    <footer className="border-t border-brand-dark bg-brand-dark text-white">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="grid gap-8 md:grid-cols-2 xl:grid-cols-4">
          <div>
            <div className="flex items-center gap-3 mb-4">
              <img
                src={logoImg}
                alt={`${storeConfig.name} logo`}
                loading="lazy"
                className="h-10 w-auto object-contain"
              />
              <span className="font-sans text-sm font-semibold uppercase tracking-[0.18em] text-brand-secondary">
                {storeConfig.name}
              </span>
            </div>
            <p className="leading-relaxed text-neutral-400">
              {storeConfig.about}
            </p>
          </div>

          <div>
            <button
              onClick={() => toggleSection('support')}
              className="flex w-full items-center justify-between md:cursor-default md:pointer-events-none text-left"
            >
              <h3 className="text-lg font-semibold tracking-wide uppercase text-white">
                Customer Support
              </h3>
              <span className="text-white md:hidden">
                {openSection === 'support' ? '−' : '+'}
              </span>
            </button>
            <ul className={`mt-4 space-y-3 text-sm text-neutral-300 overflow-hidden transition-all duration-300 ${openSection === 'support' ? 'max-h-40' : 'max-h-0'} md:max-h-none`}>
              <li>
                <h3 className="text-lg tracking-wide uppercase text-white">
                  Complains/ Need Help/ Contact
                </h3>
                <div className="flex flex-col gap-1">
                  <a href={`mailto:${contact.email}`} className="hover:text-white transition-colors">{contact.email}</a>
                  {contact.phone && <span>{contact.phone}</span>}
                </div>
              </li>

              {contact.address && (
                <li>
                  <h3 className="text-lg font-semibold tracking-wide uppercase text-white">
                    Address
                  </h3>
                  <span>{contact.address}</span>
                </li>
              )}
            </ul>
          </div>

          <div>
            <button
              onClick={() => toggleSection('menu')}
              className="flex w-full items-center justify-between md:cursor-default md:pointer-events-none text-left"
            >
              <h3 className="text-lg font-semibold tracking-wide uppercase text-white">
                Menu
              </h3>
              <span className="text-white md:hidden">
                {openSection === 'menu' ? '−' : '+'}
              </span>
            </button>
            <ul className={`mt-4 space-y-3 text-sm text-neutral-300 overflow-hidden transition-all duration-300 ${openSection === 'menu' ? 'max-h-40' : 'max-h-0'} md:max-h-none`}>
              {storeConfig.footerMenu.map(({ label, to }) => (
                <li key={to}>
                  <Link to={to} className="hover:text-white transition-colors">{label}</Link>
                </li>
              ))}
            </ul>

            {socialLinks.length > 0 && (
              <div className="mt-6">
                <h4 className="text-sm font-semibold uppercase tracking-wide text-white">
                  Social
                </h4>
                <div className="mt-3 flex flex-wrap gap-3 text-sm text-neutral-300">
                  {socialLinks.map(([network, url]) => (
                    <a
                      key={network}
                      href={url}
                      target="_blank"
                      rel="noreferrer"
                      className="capitalize hover:text-white transition-colors"
                    >
                      {network}
                    </a>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div>
            <button
              onClick={() => toggleSection('info')}
              className="flex w-full items-center justify-between md:cursor-default md:pointer-events-none text-left"
            >
              <h3 className="text-lg font-semibold tracking-wide uppercase text-white">
                INFORMATION
              </h3>
              <span className="text-white md:hidden">
                {openSection === 'info' ? '−' : '+'}
              </span>
            </button>
            <ul className={`mt-4 space-y-3 text-sm text-neutral-300 overflow-hidden transition-all duration-300 ${openSection === 'info' ? 'max-h-60' : 'max-h-0'} md:max-h-none`}>
              <li>
                <Link to="/disclaimer" className="hover:text-white transition-colors">Disclaimer</Link>
              </li>
              <li>
                <Link to="/privacy-policy" className="hover:text-white transition-colors">Privacy Policy</Link>
              </li>
              <li>
                <Link to="/refund-policy" className="hover:text-white transition-colors">Refund Policy</Link>
              </li>
              <li>
                <Link to="/shipping-policy" className="hover:text-white transition-colors">Shipping Policy</Link>
              </li>
              <li>
                <Link to="/terms-and-conditions" className="hover:text-white transition-colors">Terms and Conditions</Link>
              </li>
              {trackingServices.length > 0 && (
                <li>
                  <button type="button" onClick={reopenConsent} className="cursor-pointer hover:text-white transition-colors">Cookie choices</button>
                </li>
              )}
            </ul>
          </div>
        </div>

        <div className="mt-10 flex flex-col items-center gap-4 border-t border-neutral-700 pt-6 text-sm text-neutral-400">
          <CurrencySelector showLabel />
          <p>© {new Date().getFullYear()} {storeConfig.name}. All rights reserved.</p>
        </div>
      </div>
    </footer>
  );
}
