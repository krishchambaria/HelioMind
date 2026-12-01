const NETWORK_RE = /failed to fetch|networkerror|network request failed|load failed/i;
const RATE_RE = /rate limit|too many|for security purposes/i;

export const isNetworkError = (e) =>
  Boolean(e) && (e.name === 'AuthRetryableFetchError' || e.status === 0 || NETWORK_RE.test(e.message ?? ''));

export const isRateLimited = (e) =>
  Boolean(e) && (e.status === 429 || /rate_limit/.test(e.code ?? '') || RATE_RE.test(e.message ?? ''));

export const isEmailNotConfirmed = (e) =>
  e?.code === 'email_not_confirmed' || /email not confirmed/i.test(e?.message ?? '');

export const isUserNotFound = (e) => e?.code === 'user_not_found';

/** Maps Supabase auth errors to clear, user-facing messages. */
export function describeAuthError(error) {
  if (!error) return '';
  if (isNetworkError(error)) return 'Network error. Check your internet connection and try again.';
  if (isRateLimited(error)) return 'Too many requests. Please wait a minute before trying again.';
  switch (error.code) {
    case 'invalid_credentials':
      return 'Incorrect email or password.';
    case 'email_not_confirmed':
      return 'Your email address has not been confirmed yet.';
    case 'user_already_exists':
    case 'email_exists':
      return 'An account with this email already exists. Try signing in instead.';
    case 'weak_password':
      return 'Password is too weak. Use at least 8 characters with upper-case, lower-case and a number.';
    case 'same_password':
      return 'Your new password must be different from your current password.';
    case 'email_address_invalid':
    case 'validation_failed':
      return 'Enter a valid email address.';
    case 'user_not_found':
      return 'No account found with this email address. Please check your email or create an account.';
    case 'signup_disabled':
      return 'New registrations are currently disabled.';
    case 'otp_expired':
    case 'session_expired':
    case 'session_not_found':
      return 'This link or session has expired. Please request a new one.';
    default:
      if (/invalid login credentials/i.test(error.message ?? '')) return 'Incorrect email or password.';
      return error.message || 'Something went wrong. Please try again.';
  }
}
