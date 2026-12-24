// Small JSON lists in localStorage. Storage can be blocked, full or edited by
// hand, so reads always return an array and writes never throw.
export const readList = (key) => {
  try {
    const value = JSON.parse(localStorage.getItem(key));
    return Array.isArray(value) ? value : [];
  } catch {
    return [];
  }
};

export const writeList = (key, list) => {
  try {
    if (list.length) localStorage.setItem(key, JSON.stringify(list));
    else localStorage.removeItem(key);
  } catch {
    // Not critical: the list just won't persist.
  }
};
