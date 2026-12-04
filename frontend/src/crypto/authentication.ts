import { bytesToBase64, concatBytes, utf8ToBytes } from "./encoding";

const KEY_LENGTH = 32;
const IV_LENGTH = 16;
const SALT_LENGTH = 32;
const HMAC_LENGTH = 32;
const HKDF_INFO = utf8ToBytes("SafeChat/message-keys/v1");
const SIGNATURE_DOMAIN = utf8ToBytes("SafeChat/signature/v1\n");
const SENT_AT_REGEX = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  return new Uint8Array(bytes).buffer as ArrayBuffer;
}

export type MessageKeys = {
  encryptionKey: Uint8Array;
  authenticationKey: Uint8Array;
};

export type MessageAuthContext = {
  messageId: string;
  chatId: string;
  fromId: string;
  toId: string;
  salt: Uint8Array;
  wrappedSessionKeyFrom: string;
  wrappedSessionKeyTo: string;
  sentAt: string;
};

export type GroupAuthContext = {
  messageId: string;
  groupId: string;
  fromId: string;
  salt: Uint8Array;
  recipientIds: string[];
  sentAt: string;
};

function validateSentAt(value: string): void {
  if (
    typeof value !== "string" ||
    !SENT_AT_REGEX.test(value) ||
    new Date(value).toISOString() !== value
  ) {
    throw new TypeError("sentAt deve ser ISO-8601 UTC com milissegundos.");
  }
}

function validateLength(
  value: Uint8Array,
  expectedLength: number,
  name: string,
): void {
  if (!(value instanceof Uint8Array) || value.length !== expectedLength) {
    throw new RangeError(`${name} deve ter ${expectedLength} bytes.`);
  }
}

function validateContext(context: MessageAuthContext): void {
  for (const [name, value] of Object.entries({
    messageId: context.messageId,
    chatId: context.chatId,
    fromId: context.fromId,
    toId: context.toId,
    wrappedSessionKeyFrom: context.wrappedSessionKeyFrom,
    wrappedSessionKeyTo: context.wrappedSessionKeyTo,
    sentAt: context.sentAt
  })) {
    if (typeof value !== "string" || value.length === 0) {
      throw new TypeError(`${name} deve ser uma string não vazia.`);
    }
  }

  validateLength(context.salt, SALT_LENGTH, "Salt HKDF");
}

function validateGroupContext(context: GroupAuthContext): void {
  for (const [name, value] of Object.entries({
    messageId: context.messageId,
    groupId: context.groupId,
    fromId: context.fromId,
    sentAt: context.sentAt
  })) {
    if (typeof value !== "string" || value.length === 0) {
      throw new TypeError(`${name} deve ser uma string não vazia.`);
    }
  }

  validateLength(context.salt, SALT_LENGTH, "Salt HKDF");

  if (
    !Array.isArray(context.recipientIds) ||
    context.recipientIds.length === 0
  ) {
    throw new TypeError("recipientIds deve ser uma lista não vazia.");
  }

  const unique = new Set(context.recipientIds);

  if (
    unique.size !== context.recipientIds.length ||
    context.recipientIds.some((id) => typeof id !== "string" || id.length === 0)
  ) {
    throw new TypeError("recipientIds contém valores inválidos ou repetidos.");
  }

  if (!unique.has(context.fromId)) {
    throw new Error("O remetente deve estar entre os destinatários.");
  }
}

function canonicalMessage(
  context: MessageAuthContext,
  iv: Uint8Array,
  ciphertext: Uint8Array,
): Uint8Array {
  validateContext(context);
  validateLength(iv, IV_LENGTH, "IV");

  if (!(ciphertext instanceof Uint8Array)) {
    throw new TypeError("O texto cifrado deve ser um Uint8Array.");
  }

  const canonical = JSON.stringify({
    protocol: "SafeChat",
    version: 2,                
    messageId: context.messageId,
    chatId: context.chatId,
    fromId: context.fromId,
    toId: context.toId,
    salt: bytesToBase64(context.salt),
    wrappedSessionKeyFrom: context.wrappedSessionKeyFrom,
    wrappedSessionKeyTo: context.wrappedSessionKeyTo,
    sentAt: context.sentAt,    
    iv: bytesToBase64(iv),
    ciphertext: bytesToBase64(ciphertext),
  });

  return utf8ToBytes(canonical);
}

function canonicalGroupMessage(
  context: GroupAuthContext,
  iv: Uint8Array,
  ciphertext: Uint8Array,
): Uint8Array {
  validateGroupContext(context);
  validateLength(iv, IV_LENGTH, "IV");

  if (!(ciphertext instanceof Uint8Array)) {
    throw new TypeError("O texto cifrado deve ser um Uint8Array.");
  }

  const recipientIds = [...context.recipientIds].sort();

  const canonical = JSON.stringify({
    protocol: "SafeChat",
    version: 1,
    type: "group",
    messageId: context.messageId,
    groupId: context.groupId,
    fromId: context.fromId,
    salt: bytesToBase64(context.salt),
    recipientIds,
    iv: bytesToBase64(iv),
    ciphertext: bytesToBase64(ciphertext),
    sentAt: context.sentAt
  });

  return utf8ToBytes(canonical);
}

export async function deriveMessageKeys(
  sessionKey: Uint8Array,
  salt: Uint8Array,
): Promise<MessageKeys> {
  validateLength(sessionKey, KEY_LENGTH, "Chave de sessão");
  validateLength(salt, SALT_LENGTH, "Salt HKDF");

  const material = await crypto.subtle.importKey(
    "raw",
    toArrayBuffer(sessionKey),
    "HKDF",
    false,
    ["deriveBits"],
  );

  const derived = await crypto.subtle.deriveBits(
    {
      name: "HKDF",
      hash: "SHA-256",
      salt: toArrayBuffer(salt),
      info: toArrayBuffer(HKDF_INFO),
    },
    material,
    512,
  );

  const bytes = new Uint8Array(derived);

  return {
    encryptionKey: bytes.slice(0, KEY_LENGTH),
    authenticationKey: bytes.slice(KEY_LENGTH, KEY_LENGTH * 2),
  };
}

async function importHmacKey(
  authenticationKey: Uint8Array,
): Promise<CryptoKey> {
  validateLength(authenticationKey, KEY_LENGTH, "Chave HMAC");

  return crypto.subtle.importKey(
    "raw",
    toArrayBuffer(authenticationKey),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"],
  );
}

async function signData(
  authenticationKey: Uint8Array,
  data: Uint8Array,
): Promise<Uint8Array> {
  const key = await importHmacKey(authenticationKey);

  const signature = await crypto.subtle.sign(
    "HMAC",
    key,
    toArrayBuffer(data),
  );

  return new Uint8Array(signature);
}

async function verifyData(
  authenticationKey: Uint8Array,
  data: Uint8Array,
  receivedTag: Uint8Array,
): Promise<boolean> {
  if (
    !(receivedTag instanceof Uint8Array) ||
    receivedTag.length !== HMAC_LENGTH
  ) {
    return false;
  }

  const key = await importHmacKey(authenticationKey);

  return crypto.subtle.verify(
    "HMAC",
    key,
    toArrayBuffer(receivedTag),
    toArrayBuffer(data),
  );
}

// chat nofmal

export async function createMessageHmac(
  authenticationKey: Uint8Array,
  context: MessageAuthContext,
  iv: Uint8Array,
  ciphertext: Uint8Array,
): Promise<Uint8Array> {
  return signData(
    authenticationKey,
    canonicalMessage(context, iv, ciphertext),
  );
}

export async function verifyMessageHmac(
  authenticationKey: Uint8Array,
  context: MessageAuthContext,
  iv: Uint8Array,
  ciphertext: Uint8Array,
  receivedTag: Uint8Array,
): Promise<boolean> {
  return verifyData(
    authenticationKey,
    canonicalMessage(context, iv, ciphertext),
    receivedTag,
  );
}

// grupo

export async function createGroupMessageHmac(
  authenticationKey: Uint8Array,
  context: GroupAuthContext,
  iv: Uint8Array,
  ciphertext: Uint8Array,
): Promise<Uint8Array> {
  return signData(
    authenticationKey,
    canonicalGroupMessage(context, iv, ciphertext),
  );
}

export async function verifyGroupMessageHmac(
  authenticationKey: Uint8Array,
  context: GroupAuthContext,
  iv: Uint8Array,
  ciphertext: Uint8Array,
  receivedTag: Uint8Array,
): Promise<boolean> {
  return verifyData(
    authenticationKey,
    canonicalGroupMessage(context, iv, ciphertext),
    receivedTag,
  );
}


export function messageSigningInput(
  context: MessageAuthContext,
  iv: Uint8Array,
  ciphertext: Uint8Array,
): Uint8Array {
  return concatBytes(
    SIGNATURE_DOMAIN,
    canonicalMessage(context, iv, ciphertext),
  );
}

export function groupMessageSigningInput(
  context: GroupAuthContext,
  iv: Uint8Array,
  ciphertext: Uint8Array,
): Uint8Array {
  return concatBytes(
    SIGNATURE_DOMAIN,
    canonicalGroupMessage(context, iv, ciphertext),
  );
}