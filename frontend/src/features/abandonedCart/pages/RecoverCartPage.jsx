import { useEffect, useState } from "react";
import { useDispatch } from "react-redux";
import { Link, useNavigate, useParams } from "react-router-dom";
import { toast } from "react-toastify";
import SEO from "../../../components/SEO";
import { storeConfig } from "../../../config/storeConfig";
import { restoreCart } from "../../cart/cartSlice";
import { restoreAbandonedCartApi } from "../api/abandonedCartApi";

const MESSAGES = {
  expired: { title: "This link no longer works", text: "The cart was already ordered, or the link is too old." },
  empty: { title: "These items are sold out", text: "Nothing that was in this cart can be ordered right now." },
  failed: { title: "We couldn't open your cart", text: "Check your connection and try again." },
};

// Where the link in the reminder email leads
export default function RecoverCartPage() {
  const { token } = useParams();
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const [attempt, setAttempt] = useState(0);
  const [problem, setProblem] = useState(null); // A key of MESSAGES

  useEffect(() => {
    let active = true;
    restoreAbandonedCartApi(token)
      .then(({ data: { items, unavailableCount } }) => {
        if (!active) return;
        if (!items.length) {
          setProblem("empty");
          return;
        }
        dispatch(restoreCart(items));
        if (unavailableCount > 0) {
          toast.info(unavailableCount === 1 ? "One item has sold out and isn't in your cart." : `${unavailableCount} items have sold out and aren't in your cart.`);
        }
        navigate("/checkout", { replace: true });
      })
      .catch((error) => {
        if (active) setProblem([403, 404].includes(error.statusCode) ? "expired" : "failed");
      });
    return () => {
      active = false;
    };
  }, [attempt, dispatch, navigate, token]);

  const retry = () => {
    setProblem(null);
    setAttempt(attempt + 1);
  };

  return (
    <div className="mx-auto max-w-lg px-2 py-20 text-center md:py-28">
      <SEO title={`Your Cart | ${storeConfig.name}`} description={`Return to your ${storeConfig.name} cart.`} noindex />
      {problem ? (
        <div role="alert">
          <h1 className="text-3xl font-serif text-brand-dark">{MESSAGES[problem].title}</h1>
          <p className="mt-3 text-neutral-600">{MESSAGES[problem].text}</p>
          {problem === "failed" ? (
            <button type="button" onClick={retry} className="mt-8 cursor-pointer bg-brand-dark px-8 py-3.5 text-sm font-medium text-white transition-colors hover:bg-brand-primary">Try again</button>
          ) : (
            <Link to="/products" className="mt-8 inline-block bg-brand-dark px-8 py-3.5 text-sm font-medium text-white transition-colors hover:bg-brand-primary">Browse the shop</Link>
          )}
        </div>
      ) : (
        <p role="status" className="text-neutral-600">Opening your cart...</p>
      )}
    </div>
  );
}
