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

const getChoiceProblems = (env) => [["STORE_PLAN", PLANS], ["COOKIE_SAME_SITE", SAME_SITE_VALUES]]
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
    if (env.NODE_ENV === "production") {
        const problems = getConfigProblems(env);
        if (problems.length) throw new Error(`Fix these environment variables:\n- ${problems.join("\n- ")}`);
        return;
    }
    for (const problem of getChoiceProblems(env)) console.warn(problem);
};
