import { useSelector } from "react-redux";
import { storeConfig } from "../../../config/storeConfig";
import { getThemeLayout, resolveThemePreset } from "../../../config/theme";

// Written into the HTML by the build. Used until the settings request says
// which plan the store has, so the design doesn't change after the first paint.
const builtPreset = document.documentElement.dataset.theme;

export default function useThemePreset() {
  const plan = useSelector((state) => state.settings.plan);
  return resolveThemePreset(storeConfig.themePreset, plan ?? builtPreset);
}

export const useThemeLayout = () => getThemeLayout(useThemePreset());
