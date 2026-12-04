import { base64ToBytes, bytesToBase64 } from "../crypto/encoding";
import {
  createEncryptedGroupMessage,
  createEncryptedMessage,
  decryptReceivedGroupMessage,
  decryptReceivedMessage,
  type GroupMessageIdentity,
  type MessageIdentity,
} from "../crypto/messageProtocol";
import type {
  EncryptedGroupMessageEnvelope,
  EncryptedMessageEnvelope,
  GroupMemberPublicKey,
  GroupRecipientKey,
  WrappedSessionKeys,
} from "../crypto/types";

const RSA_ALGORITHM: RsaHashedImportParams = {
  name: "RSA-OAEP",
  hash: "SHA-256",
};

import { importSigningPublicKey } from "../crypto/signing";

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy.buffer;
}

async function importPublicKey(
  publicKeyBase64: string,
): Promise<CryptoKey> {
  if (!publicKeyBase64) {
    throw new Error("A chave pública não foi informada.");
  }

  const publicKeyBytes = base64ToBytes(publicKeyBase64);

  return crypto.subtle.importKey(
    "spki",
    toArrayBuffer(publicKeyBytes),
    RSA_ALGORITHM,
    false,
    ["encrypt"],
  );
}

async function wrapSessionKey(
  sessionKey: Uint8Array,
  senderPublicKeyBase64: string,
  recipientPublicKeyBase64: string,
): Promise<WrappedSessionKeys> {
  const [senderKey, recipientKey] = await Promise.all([
    importPublicKey(senderPublicKeyBase64),
    importPublicKey(recipientPublicKeyBase64),
  ]);

  const sessionKeyBuffer = toArrayBuffer(sessionKey);

  const [wrappedFrom, wrappedTo] = await Promise.all([
    crypto.subtle.encrypt(
      { name: "RSA-OAEP" },
      senderKey,
      sessionKeyBuffer,
    ),
    crypto.subtle.encrypt(
      { name: "RSA-OAEP" },
      recipientKey,
      sessionKeyBuffer,
    ),
  ]);

  return {
    wrappedSessionKeyFrom: bytesToBase64(new Uint8Array(wrappedFrom)),
    wrappedSessionKeyTo: bytesToBase64(new Uint8Array(wrappedTo)),
  };
}

async function wrapSessionKeyForMembers(
  sessionKey: Uint8Array,
  members: GroupMemberPublicKey[],
): Promise<GroupRecipientKey[]> {
  const sessionKeyBuffer = toArrayBuffer(sessionKey);

  return Promise.all(
    members.map(async (member) => {
      const publicKey = await importPublicKey(member.publicKey);

      const wrapped = await crypto.subtle.encrypt(
        { name: "RSA-OAEP" },
        publicKey,
        sessionKeyBuffer,
      );

      return {
        userId: member.userId,
        wrappedSessionKey: bytesToBase64(new Uint8Array(wrapped)),
      };
    }),
  );
}

async function unwrapSessionKey(
  wrappedSessionKey: string,
  privateKey: CryptoKey,
): Promise<Uint8Array> {
  if (privateKey.algorithm.name !== "RSA-OAEP") {
    throw new Error("A chave privada não é compatível com RSA-OAEP.");
  }

  const raw = await crypto.subtle.decrypt(
    { name: "RSA-OAEP" },
    privateKey,
    toArrayBuffer(base64ToBytes(wrappedSessionKey)),
  );

  return new Uint8Array(raw);
}

export async function encryptMessage(
  text: string,
  identity: MessageIdentity,
  senderPublicKeyBase64: string,
  recipientPublicKeyBase64: string,
  signingKey: CryptoKey,
) {
  if (typeof text !== "string" || text.trim().length === 0) {
    throw new Error("A mensagem não pode estar vazia.");
  }

  return createEncryptedMessage(
    text,
    identity,
    (sessionKey) =>
      wrapSessionKey(
        sessionKey,
        senderPublicKeyBase64,
        recipientPublicKeyBase64,
      ),
    signingKey,
  );
}

export async function decryptMessage(
  envelope: EncryptedMessageEnvelope,
  wrappedSessionKey: string,
  privateKey: CryptoKey,
  senderSigningPublicKeyBase64: string,
): Promise<string> {
  if (!wrappedSessionKey) {
    throw new Error("A chave de sessão encapsulada não foi encontrada.");
  }

  const senderSigningKey = await importSigningPublicKey(
    base64ToBytes(senderSigningPublicKeyBase64),
  );

  const sessionKey = await unwrapSessionKey(wrappedSessionKey, privateKey);

  try {
    return await decryptReceivedMessage(
      envelope,
      sessionKey,
      senderSigningKey,
    );
  } finally {
    sessionKey.fill(0);
  }
}

export async function encryptGroupMessage(
  text: string,
  identity: GroupMessageIdentity,
  members: GroupMemberPublicKey[],
  signingKey: CryptoKey,
) {
  if (typeof text !== "string" || text.trim().length === 0) {
    throw new Error("A mensagem não pode estar vazia.");
  }

  if (!members.some((member) => member.userId === identity.fromId)) {
    throw new Error("O remetente deve estar na lista de membros do grupo.");
  }

  return createEncryptedGroupMessage(
    text,
    identity,
    (sessionKey) => wrapSessionKeyForMembers(sessionKey, members),
    signingKey,
  );
}

export async function decryptGroupMessage(
  envelope: EncryptedGroupMessageEnvelope,
  privateKey: CryptoKey,
  senderSigningPublicKeyBase64: string,
): Promise<string> {
  if (!envelope.wrappedSessionKey) {
    throw new Error("Esta mensagem não foi cifrada para você.");
  }

  const senderSigningKey = await importSigningPublicKey(
    base64ToBytes(senderSigningPublicKeyBase64),
  );

  const sessionKey = await unwrapSessionKey(
    envelope.wrappedSessionKey,
    privateKey,
  );

  try {
    return await decryptReceivedGroupMessage(
      envelope,
      sessionKey,
      senderSigningKey,
    );
  } finally {
    sessionKey.fill(0);
  }
}