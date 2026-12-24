import React from "react";
import ReactDOM from "react-dom/client";
import { Provider } from "react-redux";
import { store } from "./app/store";
import App from "./App";
import "./index.css";
import { GoogleOAuthProvider } from "@react-oauth/google";
import { HelmetProvider } from "react-helmet-async";

// Disable browser native scroll restoration immediately so it does not interfere with async page loads
if (typeof window !== "undefined" && "scrollRestoration" in window.history) {
  window.history.scrollRestoration = "manual";
}

const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID;

// The tags in the served HTML are for crawlers and link previews. From here on
// each page sets its own (components/SEO.jsx), and two sets would clash.
document.head.querySelectorAll("[data-prerendered]").forEach((tag) => tag.remove());

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <Provider store={store}>
      <GoogleOAuthProvider clientId={clientId}>
        <HelmetProvider>
          <App />
        </HelmetProvider>
      </GoogleOAuthProvider>
    </Provider>
  </React.StrictMode>,
);
