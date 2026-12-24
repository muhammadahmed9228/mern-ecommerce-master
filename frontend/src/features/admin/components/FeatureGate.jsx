import { useSelector } from "react-redux";
import { Link } from "react-router-dom";
import useFeature from "../../settings/hooks/useFeature";

// For admin pages whose API answers 403 while the feature is off
export default function FeatureGate({ feature, name, children }) {
  const enabled = useFeature(feature);
  const isReady = useSelector((state) => state.settings.isLoaded);

  if (!isReady) return <div className="py-10 text-center">Loading...</div>;
  if (enabled) return children;
  return (
    <p className="py-10 text-neutral-700">
      {name} are turned off. You can turn them on in{" "}
      <Link to="/admin/settings" className="underline underline-offset-4 hover:text-brand-primary">Settings</Link> if your plan includes them.
    </p>
  );
}
