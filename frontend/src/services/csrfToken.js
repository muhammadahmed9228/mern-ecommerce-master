// The CSRF token is shared by every tab through a cookie, but each tab also
// remembers it. When the cookie has changed, the server refuses the remembered
// token, so the request is sent once more with a new one.
const INVALID_TOKEN_MESSAGE = "Invalid CSRF token"; // From csrf.middleware.js on the backend

export const isCsrfError = (error) =>
  error.response?.status === 403 && error.response.data?.message === INVALID_TOKEN_MESSAGE;

// `fetchToken` resolves to a token. Requests made at the same time share one fetch.
export const createCsrfTokenStore = (fetchToken) => {
  let token = null;
  let pending = null;

  return {
    get: () => {
      if (token) return Promise.resolve(token);
      pending ??= fetchToken()
        .then((fetched) => {
          token = fetched;
          return fetched;
        })
        .finally(() => {
          pending = null;
        });
      return pending;
    },
    // Only forgets the token that was refused, not a newer one
    discard: (refused) => {
      if (token === refused) token = null;
    },
  };
};
