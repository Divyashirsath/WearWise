/** Reads the session tokens from a password recovery link, or null if it is not one. */
export function readRecoveryLink(url: string | null): { access_token: string; refresh_token: string } | null {
  const params = new URLSearchParams(url?.split('#')[1] ?? '');
  const access_token = params.get('access_token');
  const refresh_token = params.get('refresh_token');
  return params.get('type') === 'recovery' && access_token && refresh_token ? { access_token, refresh_token } : null;
}
