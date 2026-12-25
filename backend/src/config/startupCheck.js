import { PLANS } from "./features.js";
import { SAME_SITE_VALUES } from "./cookies.js";

const REQUIRED = [
    "MONGODB_URI", "ACCESS_TOKEN_SECRET", "ACCESS_TOKEN_EXPIRY", "REFRESH_TOKEN_SECRET", "REFRESH_TOKEN_EXPIRY",
    "CLIENT_URL", "CORS_ORIGIN", "TURNSTILE_SECRET_KEY", "RESEND_API_KEY", "EMAIL_FROM",
    "IMAGEKIT_PUBLIC_KEY", "IMAGEKIT_PRIVATE_KEY", "IMAGEKIT_URL_ENDPOINT"
];
const OPTIONAL = ["GOOGLE_CLIENT_ID"]; // May be missing, but not a placeholder

// The values in .env.example
const PLACEHOLDER = /your_|change_me|@example\.com/i;
// Cloudflare's public test keys: they accept or refuse everyone
const TURNSTILE_TEST_SECRET = /^[123]x0+AA$/;

const isAccepted = (check) => {
    try {
        check();
        return true;
    } catch {
        return false;
    }
};

// Add-ons whose keys only work together. Leaving all of them out is fine.
const KEY_GROUPS = {
    "Online payments": ["SAFEPAY_API_KEY", "SAFEPAY_SECRET_KEY", "SAFEPAY_WEBHOOK_SECRET"],
    "PostEx booking": ["POSTEX_API_TOKEN", "POSTEX_PICKUP_ADDRESS_CODE"],
    "WhatsApp updates": ["WHATSAPP_TOKEN", "WHATSAPP_PHONE_NUMBER_ID"],
    "WhatsApp delivery reports": ["WHATSAPP_APP_SECRET", "WHATSAPP_WEBHOOK_VERIFY_TOKEN"]
};

// Never a reason to stop: the rest of the store works without them
export const getAddOnWarnings = (env = process.env) => {
    const warnings = Object.entries(KEY_GROUPS).flatMap(([name, keys]) => {
        const missing = keys.filter((key) => !env[key]?.trim());
        return missing.length && missing.length < keys.length ? [`${name}: stays off until ${missing.join(" and ")} is set`] : [];
    });
    const isSandbox = !["production", "live"].includes(env.SAFEPAY_ENV?.trim().toLowerCase());
    if (env.NODE_ENV === "production" && env.SAFEPAY_SECRET_KEY?.trim() && isSandbox) {
        warnings.push(env.SAFEPAY_ALLOW_SANDBOX?.trim().toLowerCase() === "true"
            ? "SAFEPAY_ALLOW_SANDBOX is on: test cards count as real payments. Use it only for a test store."
            : "Online payments: stays off because SAFEPAY_ENV is sandbox. Set it to production, with the live keys.");
    }
    return warnings;
};

const getMarketProblems = (env) => {
    const problems = [];
    const [timeZone, currency] = [env.STORE_TIMEZONE?.trim(), env.STORE_CURRENCY?.trim().toUpperCase()];
    if (timeZone && !isAccepted(() => new Intl.DateTimeFormat("en", { timeZone }))) {
        problems.push("STORE_TIMEZONE must be a time zone name, such as Europe/London");
    }
    if (currency && !/^[A-Z]{3}$/.test(currency)) {
        problems.push("STORE_CURRENCY must be a three-letter code, such as USD");
    }
    // The default rate is in rupees
    if (currency && currency !== "PKR" && !env.SHIPPING_FLAT_RATE?.trim()) {
        problems.push("SHIPPING_FLAT_RATE must be set when STORE_CURRENCY is not PKR");
    }
    return problems;
};

const CHOICES = [
    ["STORE_PLAN", PLANS],
    ["COOKIE_SAME_SITE", SAME_SITE_VALUES],
    ["PAYMENT_PROVIDER", ["safepay", "payfast"]],
    ["SAFEPAY_ENV", ["sandbox", "production", "live"]],
    ["COURIER_PROVIDER", ["postex", "mock"]]
];

const getChoiceProblems = (env) => CHOICES
    .filter(([name, values]) => env[name]?.trim() && !values.includes(env[name].trim().toLowerCase()))
    .map(([name, values]) => `${name} must be one of: ${values.join(", ")}`)
    .concat(getMarketProblems(env));

export const getConfigProblems = (env = process.env) => {
    const problems = [];
    for (const name of [...REQUIRED, ...OPTIONAL]) {
        const value = env[name]?.trim();
        if (!value) {
            if (REQUIRED.includes(name)) problems.push(`${name} is not set`);
        } else if (PLACEHOLDER.test(value)) {
            problems.push(`${name} is still the placeholder from .env.example`);
        }
    }
    if (TURNSTILE_TEST_SECRET.test(env.TURNSTILE_SECRET_KEY?.trim())) {
        problems.push("TURNSTILE_SECRET_KEY is a Cloudflare test key, which turns bot protection off");
    }
    return [...problems, ...getChoiceProblems(env)];
};

// Production refuses to start with a broken configuration. Elsewhere only
// mistyped choices are reported, as placeholders are normal there. The values
// themselves are never printed.
export const checkConfig = (env = process.env) => {
    for (const warning of getAddOnWarnings(env)) console.warn(warning);
    if (env.NODE_ENV === "production") {
        const problems = getConfigProblems(env);
        if (problems.length) throw new Error(`Fix these environment variables:\n- ${problems.join("\n- ")}`);
        return;
    }
    for (const problem of getChoiceProblems(env)) console.warn(problem);
};
