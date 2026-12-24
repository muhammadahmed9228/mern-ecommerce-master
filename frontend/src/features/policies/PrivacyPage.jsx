import { getPrivacyPolicy } from "../../config/policies";
import { trackingServices } from "../../utils/analytics";
import useFeature from "../settings/hooks/useFeature";
import PolicyPage from "./components/PolicyPage";

export default function PrivacyPage() {
  const cartReminders = useFeature("abandonedCart");
  return <PolicyPage policy={getPrivacyPolicy({ trackingServices, cartReminders })} />;
}
