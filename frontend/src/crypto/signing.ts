const KEY_ALGORITHM = { name: "ECDSA", namedCurve: "P-256" } as const;
const SIGNATURE_ALGORITHM = { name: "ECDSA", hash: "SHA-256" } as const;

export const SIGNATURE_LENGTH = 64;

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  return new Uint8Array(bytes).buffer as ArrayBuffer;
}

export type SigningKeyMaterial = {
  publicKey: Uint8Array;
  privateKey: Uint8Array;
};

export async function generateSigningKeyPair(): Promise<SigningKeyMaterial> {
  const pair = await crypto.subtle.generateKey(KEY_ALGORITHM, true, [
    "sign",
    "verify",
  ]);

  const [publicKey, privateKey] = await Promise.all([
    crypto.subtle.exportKey("spki", pair.publicKey),
    crypto.subtle.exportKey("pkcs8", pair.privateKey),
  ]);

  return {
    publicKey: new Uint8Array(publicKey),
    privateKey: new Uint8Array(privateKey),
  };
}

export function importSigningPrivateKey(pkcs8: Uint8Array): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    "pkcs8",
    toArrayBuffer(pkcs8),
    KEY_ALGORITHM,
    false,
    ["sign"],
  );
}

export function importSigningPublicKey(spki: Uint8Array): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    "spki",
    toArrayBuffer(spki),
    KEY_ALGORITHM,
    false,
    ["verify"],
  );
}

export async function signBytes(
  privateKey: CryptoKey,
  data: Uint8Array,
): Promise<Uint8Array> {
  const signature = await crypto.subtle.sign(
    SIGNATURE_ALGORITHM,
    privateKey,
    toArrayBuffer(data),
  );

  return new Uint8Array(signature);
}

export async function verifyBytes(
  publicKey: CryptoKey,
  data: Uint8Array,
  signature: Uint8Array,
): Promise<boolean> {
  if (!(signature instanceof Uint8Array) || signature.length !== SIGNATURE_LENGTH) {
    return false;
  }

  return crypto.subtle.verify(
    SIGNATURE_ALGORITHM,
    publicKey,
    toArrayBuffer(signature),
    toArrayBuffer(data),
  );
}