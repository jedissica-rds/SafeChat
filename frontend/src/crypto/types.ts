export type SendEncryptedMessageDto = {
  id: string;
  chatId: string;
  wrappedSessionKeyFrom: string;
  wrappedSessionKeyTo: string;
  iv: string;
  keyDerivationSalt: string;
  ciphertext: string;
  hmac: string;
  signature: string;
  sentAt: string;
};

export type SendEncryptedGroupMessageDto = {
  id: string;
  groupId: string;
  recipients: GroupRecipientKey[];
  iv: string;
  keyDerivationSalt: string;
  ciphertext: string;
  hmac: string;
  signature: string;
  sentAt: string;
};

export type EncryptedMessageEnvelope = SendEncryptedMessageDto & {
  fromId: string;
  toId: string;
  seq: number;
  status: "stored" | "delivered" | "read";
};

export type RecipientPublicKey = {
  userId: string;
  publicKey: string;
};

export type MessageKeys = {
  encryptionKey: Uint8Array;
  authenticationKey: Uint8Array;
};

export type GeneratedUserKeys = {
  publicKey: string;
  encryptedPrivateKey: string;
  salt: string;
  authKey: string;
};

export type WrappedSessionKeys = {
  wrappedSessionKeyFrom: string;
  wrappedSessionKeyTo: string;
};


export type GroupRecipientKey = {
  userId: string;
  wrappedSessionKey: string;
};

export type GroupMemberPublicKey = {
  userId: string;
  publicKey: string;
};

export type EncryptedGroupMessageEnvelope = Omit<
  SendEncryptedGroupMessageDto,
  "recipients"
> & {
  fromId: string;
  fromUsername: string;
  seq: number;
  status: "stored" | "delivered" | "read";
  recipientIds: string[];
  wrappedSessionKey: string | null;
};