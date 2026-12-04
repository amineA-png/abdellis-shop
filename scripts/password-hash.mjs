// The one password-hash format: pbkdf2$100000$<salt b64>$<hash b64> (PBKDF2-SHA256).
// Pure WebCrypto so it runs in Node (create-owner.mjs) and is importable from tests.
// Workers' WebCrypto caps PBKDF2 at 100000 iterations, so that is the exact value.
export const PBKDF2_ITERATIONS = 100000;

const b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf)));

export async function hashPassword(pw) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(pw), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations: PBKDF2_ITERATIONS }, key, 256);
  return `pbkdf2$${PBKDF2_ITERATIONS}$${b64(salt)}$${b64(bits)}`;
}
