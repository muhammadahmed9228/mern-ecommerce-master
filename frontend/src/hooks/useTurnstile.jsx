import { useCallback, useState } from "react";
import { Turnstile } from "@marsidev/react-turnstile";
import { storeConfig } from "../config/storeConfig";

// Cloudflare's security check for a form: render `widget` and send `token`.
// A token works only once, so call `reset` after every failed attempt.
export default function useTurnstile() {
  const [token, setToken] = useState(null);
  const [attempt, setAttempt] = useState(0);

  const reset = useCallback(() => {
    setToken(null);
    setAttempt((current) => current + 1); // The new key mounts a fresh widget
  }, []);

  const widget = (
    <Turnstile
      key={attempt}
      siteKey={storeConfig.turnstileSiteKey}
      onSuccess={setToken}
      onExpire={() => setToken(null)}
    />
  );

  return { token, reset, widget };
}
