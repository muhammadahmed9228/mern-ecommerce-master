import { useSelector } from "react-redux";
import NotFoundPage from "../../../pages/NotFoundPage";
import useFeature from "../../settings/hooks/useFeature";

// The journal only exists while the store has it switched on
export default function JournalGate({ children }) {
  const enabled = useFeature("blog");
  const isReady = useSelector((state) => state.settings.isLoaded);
  if (enabled) return children;
  return isReady ? <NotFoundPage /> : <div role="status" className="py-20 text-center text-neutral-600">Loading...</div>;
}
