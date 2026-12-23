// Web Crypto runs the expensive derivation on the client to fit the free Worker CPU budget.
// Treat its output as a password: never log it or store it on this device.
export async function derivePassword(password: string, salt: string) {
  const utf8 = new TextEncoder();
  const material = await crypto.subtle.importKey(
    "raw",
    utf8.encode(password),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  const bits = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      hash: "SHA-256",
      iterations: 600000,
      salt: utf8.encode(salt),
    },
    material,
    256,
  );
  return btoa(String.fromCharCode(...new Uint8Array(bits)));
}
