import { useLayoutEffect } from "react";
import { useLocation } from "react-router-dom";
import useThemePreset from "../features/settings/hooks/useThemePreset";

// Puts the design preset on <html>, where the CSS picks it up. The admin keeps
// its own look, whichever preset the storefront uses.
export default function ThemePreset() {
  const preset = useThemePreset();
  const isAdmin = /^\/admin(\/|$)/.test(useLocation().pathname);

  useLayoutEffect(() => {
    const { dataset } = document.documentElement;
    if (isAdmin) delete dataset.theme;
    else dataset.theme = preset;
  }, [preset, isAdmin]);

  return null;
}
