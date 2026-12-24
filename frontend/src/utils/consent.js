// The visitor's answer to the cookie banner: "accepted", "declined" or null.
// Tracking (utils/analytics.js) stays off until it is "accepted".
const STORAGE_KEY = "trackingConsent";
const ANSWERS = ["accepted", "declined"];

const listeners = new Set();
let answerInMemory = null; // Used when storage is blocked
let isReopened = false;

const notify = () => listeners.forEach((listener) => listener());

export const getConsent = () => {
  try {
    const answer = localStorage.getItem(STORAGE_KEY);
    return ANSWERS.includes(answer) ? answer : answerInMemory;
  } catch {
    return answerInMemory;
  }
};

export const setConsent = (answer) => {
  answerInMemory = answer;
  isReopened = false;
  try {
    localStorage.setItem(STORAGE_KEY, answer);
  } catch {
    // Kept in memory: the banner returns on the next visit
  }
  notify();
};

export const shouldAskConsent = () => isReopened || getConsent() === null;

// For the footer link. The earlier answer counts until a new one is given.
export const reopenConsent = () => {
  isReopened = true;
  notify();
};

export const subscribeToConsent = (listener) => {
  listeners.add(listener);
  globalThis.window?.addEventListener?.("storage", listener); // Answers given in another tab
  return () => {
    listeners.delete(listener);
    globalThis.window?.removeEventListener?.("storage", listener);
  };
};
