import { request } from "./Http";

export interface ApiResponse<T> {
  status: string;
  code: string;
  message: string;
  data: T;
}

export interface Chat {
  id: string;
  createdAt: string;
  contact: {
    id: string;
    username: string;
    name: string;
    publicKey: string;
  };
}

export interface StoredMessage {
  id: string;
  chatId: string;
  fromId: string;
  toId: string;
  ciphertext: string;
  iv: string;
  hmac: string;
  signature: string;
  keyDerivationSalt: string;
  wrappedSessionKeyFrom: string;
  wrappedSessionKeyTo: string;
  sentAt: string;
  seq: number;
  status: "stored" | "delivered" | "read";
}

export interface SendMessageData {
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
}

export interface StoredGroupMessage {
  id: string;
  groupId: string;
  fromId: string;
  fromUsername: string;
  ciphertext: string;
  iv: string;
  hmac: string;
  signature: string;
  keyDerivationSalt: string;
  recipientIds: string[];
  wrappedSessionKey: string | null;
  sentAt: string;
  seq: number;
  status: "stored" | "delivered" | "read";
}

export interface SendGroupMessageData {
  id: string;
  groupId: string;
  recipients: { userId: string; wrappedSessionKey: string }[];
  iv: string;
  keyDerivationSalt: string;
  ciphertext: string;
  hmac: string;
  signature: string;
  sentAt: string;
}

export interface ListMessagesOptions {
  afterSeq?: number;
  limit?: number;
}

function buildQuery(params: Record<string, string | number | undefined>): string {
  const query = new URLSearchParams();

  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined) {
      query.set(key, String(value));
    }
  }

  return query.toString();
}

export async function getChats(): Promise<Chat[]> {
  const response = await request<ApiResponse<Chat[]>>("/api/chats");
  return response.data;
}

export async function createChat(data: {
  username: string;
}): Promise<Chat> {
  const response = await request<ApiResponse<Chat>>("/api/chats", {
    method: "POST",
    body: JSON.stringify(data),
  });

  return response.data;
}

export async function getMessages(
  chatId: string,
  options: ListMessagesOptions = {},
): Promise<StoredMessage[]> {
  const query = buildQuery({
    chatId,
    afterSeq: options.afterSeq,
    limit: options.limit,
  });

  const response = await request<ApiResponse<StoredMessage[]>>(
    `/api/messages/getMessages?${query}`,
  );

  return response.data;
}

export async function sendMessage(
  data: SendMessageData,
): Promise<StoredMessage> {
  const response = await request<ApiResponse<StoredMessage>>(
    "/api/messages/sendMessages",
    {
      method: "POST",
      body: JSON.stringify(data),
    },
  );

  return response.data;
}

export async function getGroupMessages(
  groupId: string,
  options: ListMessagesOptions = {},
): Promise<StoredGroupMessage[]> {
  const query = buildQuery({
    groupId,
    afterSeq: options.afterSeq,
    limit: options.limit,
  });

  const response = await request<ApiResponse<StoredGroupMessage[]>>(
    `/api/messages/getGroupMessages?${query}`,
  );

  return response.data;
}

export async function sendGroupMessage(
  data: SendGroupMessageData,
): Promise<StoredGroupMessage> {
  const response = await request<ApiResponse<StoredGroupMessage>>(
    "/api/messages/groups",
    {
      method: "POST",
      body: JSON.stringify(data),
    },
  );

  return response.data;
}