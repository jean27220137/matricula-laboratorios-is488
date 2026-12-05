const TURNSTILE_VERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';

export async function verifyTurnstile(token: string, secretKey: string, ip?: string): Promise<boolean> {
  // URLSearchParams en lugar de FormData — más compatible con Cloudflare Workers
  const params = new URLSearchParams({ secret: secretKey, response: token });
  if (ip) params.append('remoteip', ip);

  try {
    const res = await fetch(TURNSTILE_VERIFY_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: params.toString(),
    });
    const data = await res.json<{ success: boolean }>();
    return data.success === true;
  } catch {
    return false;
  }
}
