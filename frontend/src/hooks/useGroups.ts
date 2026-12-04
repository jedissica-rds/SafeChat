// hooks/useGroups.ts
import {
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import type { FormEvent } from "react";

import { getSession } from "../service/authService";

import {
  createGroup,
  getGroups,
  updateGroup,
  addGroupMembers,
  removeGroupMember,
  toMemberPublicKeys,
  type Group,
  type GroupMember,
} from "../service/groupService";

import {
  encryptGroupMessage,
  decryptGroupMessage,
} from "../service/chatEnconding";

import {
  getGroupMessages,
  sendGroupMessage as sendGroupMessageToServer,
  type StoredGroupMessage,
} from "../service/chatService";

import type { EncryptedGroupMessageEnvelope } from "../crypto/types";
import type { Message, MessageStatus } from "../types/chat";

type GroupMessages = Record<string, Message[]>;

const GROUP_MESSAGE_POLL_MS = 3000;
const GROUP_LIST_POLL_MS = 10000;

function getErrorMessage(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
}

function formatTime(date?: string): string {
  if (!date) return "";

  const parsed = new Date(date);

  if (Number.isNaN(parsed.getTime())) return "";

  return parsed.toLocaleTimeString("pt-BR", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

function toMessageStatus(status: string): MessageStatus {
  switch (status) {
    case "delivered":
      return "delivered";
    case "read":
      return "read";
    case "stored":
    case "sent":
    default:
      return "sent";
  }
}

async function toDisplayGroupMessage(
  item: StoredGroupMessage,
  members: GroupMember[],
): Promise<Message> {
  const session = getSession();
  const mine = item.fromId === session?.user.id;

  let text = "[Não foi possível descriptografar a mensagem]";

  try {
    if (!session?.privateKey || !session.user.id) {
      throw new Error("Sessão sem chave privada ou ID do usuário.");
    }

    if (!item.wrappedSessionKey) {
      throw new Error("Chave de sessão não encontrada para este usuário.");
    }

    const senderSigningPublicKey = mine
      ? session.user.signingPublicKey
      : members.find((member) => member.id === item.fromId)
          ?.signingPublicKey;

    if (!senderSigningPublicKey) {
      throw new Error("Chave de assinatura do remetente não encontrada.");
    }

    const envelope: EncryptedGroupMessageEnvelope = {
      id: item.id,
      groupId: item.groupId,
      fromId: item.fromId,
      fromUsername: item.fromUsername,
      keyDerivationSalt: item.keyDerivationSalt,
      recipientIds: item.recipientIds,
      wrappedSessionKey: item.wrappedSessionKey,
      iv: item.iv,
      ciphertext: item.ciphertext,
      hmac: item.hmac,
      signature: item.signature,
      sentAt: item.sentAt,
      seq: item.seq,
      status: item.status,
    };

    text = await decryptGroupMessage(
      envelope,
      session.privateKey,
      senderSigningPublicKey,
    );
  } catch (error) {
    console.error(
      `Falha ao descriptografar mensagem de grupo ${item.id}:`,
      error,
    );
  }

  return {
    id: item.id,
    text,
    mine,
    time: formatTime(item.sentAt),
    status: toMessageStatus(item.status),
    fromId: item.fromId,
    fromUsername: item.fromUsername,
  };
}

function sameMessages(a: Message[], b: Message[]): boolean {
  return (
    a.length === b.length &&
    a.every(
      (message, index) =>
        message.id === b[index].id &&
        message.status === b[index].status,
    )
  );
}

function sameGroups(a: Group[], b: Group[]): boolean {
  if (a.length !== b.length) return false;

  return a.every((group, index) => {
    const other = b[index];

    return (
      group.id === other.id &&
      group.name === other.name &&
      group.imageUrl === other.imageUrl &&
      group.createdById === other.createdById &&
      group.members.length === other.members.length &&
      group.members.every(
        (member, memberIndex) =>
          member.id === other.members[memberIndex]?.id,
      )
    );
  });
}

export function useGroups() {
  const [groups, setGroups] = useState<Group[]>([]);
  const [activeGroupId, setActiveGroupId] = useState<string | null>(null);
  const [messages, setMessages] = useState<GroupMessages>({});

  const [loadingGroups, setLoadingGroups] = useState(true);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [creatingGroup, setCreatingGroup] = useState(false);
  const [updatingGroup, setUpdatingGroup] = useState(false);
  const [managingMembers, setManagingMembers] = useState(false);
  const [sending, setSending] = useState(false);

  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState("");

  const groupsRef = useRef<Group[]>([]);
  groupsRef.current = groups;

  const getMembers = useCallback(
    (groupId: string): GroupMember[] =>
      groupsRef.current.find((group) => group.id === groupId)?.members ?? [],
    [],
  );

  const loadGroups = useCallback(async () => {
    setLoadingGroups(true);
    setError(null);

    try {
      const result = await getGroups();

      setGroups(result);

      setActiveGroupId((current) =>
        current && result.some((group) => group.id === current)
          ? current
          : result[0]?.id ?? null,
      );
    } catch (error) {
      setError(
        getErrorMessage(error, "Não foi possível carregar os grupos."),
      );
    } finally {
      setLoadingGroups(false);
    }
  }, []);

  const loadGroupMessages = useCallback(
    async (groupId: string) => {
      setLoadingMessages(true);
      setError(null);

      try {
        const result = await getGroupMessages(groupId);

        const displayMessages = await Promise.all(
          result.map((item) =>
            toDisplayGroupMessage(item, getMembers(groupId)),
          ),
        );

        setMessages((current) => ({
          ...current,
          [groupId]: displayMessages,
        }));
      } catch (error) {
        setError(
          getErrorMessage(
            error,
            "Não foi possível carregar as mensagens do grupo.",
          ),
        );
      } finally {
        setLoadingMessages(false);
      }
    },
    [getMembers],
  );

  useEffect(() => {
    void loadGroups();
  }, [loadGroups]);

  useEffect(() => {
    if (!activeGroupId) {
      setLoadingMessages(false);
      return;
    }

    const groupId = activeGroupId;
    let cancelled = false;

    async function load() {
      setLoadingMessages(true);
      setError(null);

      try {
        const result = await getGroupMessages(groupId);

        const displayMessages = await Promise.all(
          result.map((item) =>
            toDisplayGroupMessage(item, getMembers(groupId)),
          ),
        );

        if (!cancelled) {
          setMessages((current) => ({
            ...current,
            [groupId]: displayMessages,
          }));
        }
      } catch (error) {
        if (!cancelled) {
          setError(
            getErrorMessage(
              error,
              "Não foi possível carregar as mensagens do grupo.",
            ),
          );
        }
      } finally {
        if (!cancelled) {
          setLoadingMessages(false);
        }
      }
    }

    void load();

    return () => {
      cancelled = true;
    };
  }, [activeGroupId, getMembers]);

  useEffect(() => {
    if (!activeGroupId) return;

    const groupId = activeGroupId;
    let running = false;

    async function refreshMessages() {
      if (running || document.hidden) return;

      running = true;

      try {
        const result = await getGroupMessages(groupId);

        const displayMessages = await Promise.all(
          result.map((item) =>
            toDisplayGroupMessage(item, getMembers(groupId)),
          ),
        );

        setMessages((current) =>
          sameMessages(current[groupId] ?? [], displayMessages)
            ? current
            : {
                ...current,
                [groupId]: displayMessages,
              },
        );
      } catch {
        // Uma falha pontual será recuperada na próxima consulta.
      } finally {
        running = false;
      }
    }

    const timer = window.setInterval(
      () => void refreshMessages(),
      GROUP_MESSAGE_POLL_MS,
    );

    const onVisible = () => {
      if (!document.hidden) {
        void refreshMessages();
      }
    };

    document.addEventListener("visibilitychange", onVisible);

    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [activeGroupId, getMembers]);

  useEffect(() => {
    let running = false;

    async function refreshGroups() {
      if (running || document.hidden) return;

      running = true;

      try {
        const result = await getGroups();

        setGroups((current) =>
          sameGroups(current, result) ? current : result,
        );
      } catch {
        // A próxima consulta tentará novamente.
      } finally {
        running = false;
      }
    }

    const timer = window.setInterval(
      () => void refreshGroups(),
      GROUP_LIST_POLL_MS,
    );

    return () => window.clearInterval(timer);
  }, []);

  const activeGroup =
    groups.find((group) => group.id === activeGroupId) ?? null;

  const selectGroup = useCallback((groupId: string) => {
    setActiveGroupId(groupId);
    setError(null);
  }, []);

  const createNewGroup = useCallback(
    async (name: string, usernames: string[]) => {
      const normalizedName = name.trim();

      const normalizedUsers = [
        ...new Set(
          usernames
            .map((username) => username.trim())
            .filter(Boolean),
        ),
      ];

      if (!normalizedName) {
        throw new Error("Informe o nome do grupo.");
      }

      if (normalizedUsers.length === 0) {
        throw new Error("Informe pelo menos um participante.");
      }

      setCreatingGroup(true);
      setError(null);

      try {
        const group = await createGroup({
          name: normalizedName,
          users: normalizedUsers,
        });

        setGroups((current) =>
          current.some((item) => item.id === group.id)
            ? current
            : [group, ...current],
        );

        setActiveGroupId(group.id);

        return group;
      } catch (error) {
        const message = getErrorMessage(
          error,
          "Não foi possível criar o grupo.",
        );

        setError(message);
        throw error;
      } finally {
        setCreatingGroup(false);
      }
    },
    [],
  );

  const updateGroupDetails = useCallback(
    async (
      groupId: string,
      data: {
        name?: string;
        imageUrl?: string | null;
      },
    ) => {
      setUpdatingGroup(true);
      setError(null);

      try {
        const updated = await updateGroup(groupId, data);

        setGroups((current) =>
          current.map((group) =>
            group.id === groupId ? updated : group,
          ),
        );

        return updated;
      } catch (error) {
        const message = getErrorMessage(
          error,
          "Não foi possível atualizar o grupo.",
        );

        setError(message);
        throw error;
      } finally {
        setUpdatingGroup(false);
      }
    },
    [],
  );

  const addMembers = useCallback(
    async (groupId: string, usernames: string[]) => {
      const normalizedUsers = [
        ...new Set(
          usernames
            .map((username) => username.trim())
            .filter(Boolean),
        ),
      ];

      if (normalizedUsers.length === 0) {
        throw new Error("Informe pelo menos um username.");
      }

      setManagingMembers(true);
      setError(null);

      try {
        const updated = await addGroupMembers(
          groupId,
          normalizedUsers,
        );

        setGroups((current) =>
          current.map((group) =>
            group.id === groupId ? updated : group,
          ),
        );

        return updated;
      } catch (error) {
        const message = getErrorMessage(
          error,
          "Não foi possível adicionar os participantes.",
        );

        setError(message);
        throw error;
      } finally {
        setManagingMembers(false);
      }
    },
    [],
  );

  const removeMember = useCallback(
    async (groupId: string, userId: string) => {
      setManagingMembers(true);
      setError(null);

      try {
        const updated = await removeGroupMember(groupId, userId);

        setGroups((current) =>
          current.map((group) =>
            group.id === groupId ? updated : group,
          ),
        );

        return updated;
      } catch (error) {
        const message = getErrorMessage(
          error,
          "Não foi possível remover o participante.",
        );

        setError(message);
        throw error;
      } finally {
        setManagingMembers(false);
      }
    },
    [],
  );

  const sendGroupMessage = useCallback(
    async (event: FormEvent<HTMLFormElement>) => {
      event.preventDefault();

      const text = draft.trim();

      if (!text || !activeGroup || sending) return;

      const session = getSession();

      if (!session?.privateKey || !session.signingKey || !session.user.id) {
        setError("Sessão expirada. Entre novamente.");
        return;
      }

      setSending(true);
      setError(null);

      try {
        const members = toMemberPublicKeys(activeGroup);
        console.log("signingKey:", session.signingKey, session.signingKey instanceof CryptoKey);
        const encrypted = await encryptGroupMessage(
          text,
          {
            groupId: activeGroup.id,
            fromId: session.user.id,
          },
          members,
          session.signingKey,
        );

        const saved = await sendGroupMessageToServer(encrypted);

        const displayMessage = await toDisplayGroupMessage(
          saved,
          activeGroup.members,
        );

        setMessages((current) => ({
          ...current,
          [activeGroup.id]: [
            ...(current[activeGroup.id] ?? []),
            displayMessage,
          ],
        }));

        setDraft("");
      } catch (error) {
        setError(
          getErrorMessage(
            error,
            "Não foi possível enviar a mensagem ao grupo.",
          ),
        );
      } finally {
        setSending(false);
      }
    },
    [activeGroup, draft, sending],
  );

  return {
    groups,
    activeGroup,
    activeGroupId,
    messages,
    draft,

    loadingGroups,
    loadingMessages,
    creatingGroup,
    updatingGroup,
    managingMembers,
    sending,
    error,

    setDraft,
    selectGroup,
    createNewGroup,
    updateGroupDetails,
    addMembers,
    removeMember,
    sendGroupMessage,

    reloadGroups: loadGroups,
    reloadMessages: loadGroupMessages,
  };
}