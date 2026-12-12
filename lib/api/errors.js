// One error type for every backend, so screens only need to read `kind` and
// `userMessage`.
//   kind: 'auth'     -> not signed in; show a sign-in prompt
//         'network'  -> request failed or timed out; retrying may help
//         'server'   -> the backend refused (bad data, policy, missing row)

export class ApiError extends Error {
  constructor(kind, userMessage, cause) {
    super(cause?.message || userMessage);
    this.name = 'ApiError';
    this.kind = kind;
    this.userMessage = userMessage;
    this.cause = cause;
  }
}

export function withTimeout(promise, ms, userMessage) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new ApiError('network', userMessage)), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

export function looksLikeNetworkError(error) {
  const text = `${error?.name ?? ''} ${error?.message ?? ''}`.toLowerCase();
  return text.includes('fetch') || text.includes('network') || text.includes('timeout');
}
