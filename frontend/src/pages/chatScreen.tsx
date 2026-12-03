// chatScreen.tsx
import { useEffect, useRef, useState } from "react";

import { useChat } from "../hooks/useChat";
import { useGroups } from "../hooks/useGroups";

import { Brand } from "../components/Brand";
import { Avatar } from "../components/Avatar";
import { Icon } from "../components/Icon";
import { MessageStatusView } from "../components/MessageStatusView";

import { getCurrentUser } from "../service/authService";

import {
  updateGroup,
  uploadGroupImage,
  addGroupMembers,
  removeGroupMember,
} from "../service/groupService";

type ChatScreenProps = {
  onLogout: () => void;
};

type ConversationType = "individual" | "group";

export default function ChatScreen({ onLogout }: ChatScreenProps) {
  const currentUser = getCurrentUser();

  const {
    activeId,
    activeContact,
    messages,
    query,
    draft: individualDraft,
    mobileConversation,
    visibleContacts,
    setQuery,
    setDraft: setIndividualDraft,
    setMobileConversation,
    selectContact,
    searchContact,
    sendMessage,
    resend,
    error: individualError,
    sending: individualSending,
    searchingContact,
    searchMessage,
  } = useChat();

  const {
    groups,
    activeGroup,
    activeGroupId,
    messages: groupMessages,
    draft: groupDraft,
    loadingGroups,
    loadingMessages: loadingGroupMessages,
    creatingGroup,
    sending: groupSending,
    error: groupError,
    setDraft: setGroupDraft,
    selectGroup,
    createNewGroup,
    sendGroupMessage,
    reloadGroups,
  } = useGroups();

  const [conversationType, setConversationType] =
    useState<ConversationType>("individual");

  const [showCreateGroup, setShowCreateGroup] = useState(false);
  const [showGroupDetails, setShowGroupDetails] = useState(false);

  const [newGroupName, setNewGroupName] = useState("");
  const [newGroupUsers, setNewGroupUsers] = useState("");
  const [createGroupError, setCreateGroupError] = useState("");

  const [editGroupName, setEditGroupName] = useState("");
  const [selectedGroupImage, setSelectedGroupImage] = useState<File | null>(null);
  const [newMembers, setNewMembers] = useState("");

  const [groupActionLoading, setGroupActionLoading] = useState(false);
  const [groupActionError, setGroupActionError] = useState("");

  const messageEndRef = useRef<HTMLDivElement>(null);

  const isGroupCreator =
    Boolean(activeGroup && currentUser?.id === activeGroup.createdById);

  const activeMessages =
    conversationType === "group"
      ? activeGroupId
        ? groupMessages[activeGroupId] ?? []
        : []
      : activeId
        ? messages[activeId] ?? []
        : [];

  const activeDraft =
    conversationType === "group" ? groupDraft : individualDraft;

  const activeError =
    conversationType === "group" ? groupError : individualError;

  const activeSending =
    conversationType === "group" ? groupSending : individualSending;

  const hasActiveConversation =
    conversationType === "group"
      ? Boolean(activeGroup)
      : Boolean(activeContact);

  const canSend =
    hasActiveConversation &&
    Boolean(activeDraft.trim()) &&
    !activeSending;

  useEffect(() => {
    messageEndRef.current?.scrollIntoView({
      behavior: "smooth",
    });
  }, [activeMessages.length, conversationType]);

  useEffect(() => {
    if (!activeGroup) return;

    setEditGroupName(activeGroup.name);
    setSelectedGroupImage(null);
  }, [activeGroup]);

  function handleLogout() {
    onLogout();
  }

  function handleSelectContact(contactId: string) {
    setConversationType("individual");
    selectContact(contactId);
  }

  function handleSelectGroup(groupId: string) {
    setConversationType("group");
    selectGroup(groupId);
    setMobileConversation(true);
  }

  async function handleCreateGroup(
    event: React.FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault();
    setCreateGroupError("");

    const usernames = newGroupUsers
      .split(/[,;\n]+/)
      .map((username) => username.trim())
      .filter(Boolean);

    try {
      await createNewGroup(newGroupName, usernames);

      setNewGroupName("");
      setNewGroupUsers("");
      setShowCreateGroup(false);
      setConversationType("group");
      setMobileConversation(true);
    } catch (error) {
      setCreateGroupError(
        error instanceof Error
          ? error.message
          : "Não foi possível criar o grupo.",
      );
    }
  }

  function handleDraftChange(value: string) {
    if (conversationType === "group") {
      setGroupDraft(value);
    } else {
      setIndividualDraft(value);
    }
  }

  function openGroupDetails() {
    if (!activeGroup) return;

    setEditGroupName(activeGroup.name);
    setSelectedGroupImage(null);
    setNewMembers("");
    setGroupActionError("");
    setShowGroupDetails(true);
  }

  async function handleUpdateGroup(event: React.FormEvent<HTMLFormElement>,) {
    event.preventDefault();

    if (!activeGroup || !isGroupCreator) return;

    setGroupActionLoading(true);
    setGroupActionError("");

    try {
      await updateGroup(activeGroup.id, {
        name: editGroupName.trim(),
      });

      if (selectedGroupImage) {
        await uploadGroupImage(
          activeGroup.id,
          selectedGroupImage,
        );
      }

      setSelectedGroupImage(null);

      await reloadGroups();
    } catch (error) {
      setGroupActionError(
        error instanceof Error
          ? error.message
          : "Não foi possível atualizar o grupo.",
      );
    } finally {
      setGroupActionLoading(false);
    }
  }

  async function handleAddMembers(
    event: React.FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault();

    if (!activeGroup || !isGroupCreator) return;

    const usernames = newMembers
      .split(/[,;\n]+/)
      .map((username) => username.trim())
      .filter(Boolean);

    if (usernames.length === 0) return;

    setGroupActionLoading(true);
    setGroupActionError("");

    try {
      await addGroupMembers(activeGroup.id, usernames);
      setNewMembers("");
      await reloadGroups();
    } catch (error) {
      setGroupActionError(
        error instanceof Error
          ? error.message
          : "Não foi possível adicionar os participantes.",
      );
    } finally {
      setGroupActionLoading(false);
    }
  }

  async function handleRemoveMember(userId: string, username: string) {
    if (!activeGroup || !isGroupCreator) return;

    const confirmed = window.confirm(
      `Deseja remover ${username} do grupo?`,
    );

    if (!confirmed) return;

    setGroupActionLoading(true);
    setGroupActionError("");

    try {
      await removeGroupMember(activeGroup.id, userId);
      await reloadGroups();
    } catch (error) {
      setGroupActionError(
        error instanceof Error
          ? error.message
          : "Não foi possível remover o participante.",
      );
    } finally {
      setGroupActionLoading(false);
    }
  }

  return (
    <main className="chat-page">
      <section
        className={`chat-shell ${mobileConversation ? "show-conversation" : ""
          }`}
      >
        <aside className="sidebar">
          <div className="sidebar-brand">
            <Brand compact />
          </div>

          <div className="user-row">
            <div>
              <span>Conectado como</span>
              <strong>{currentUser?.name ?? "Usuário"}</strong>
            </div>

            <button
              className="logout-button"
              type="button"
              onClick={handleLogout}
            >
              <Icon name="logout" size={16} />
              Sair
            </button>
          </div>

          <form
            className="search-field"
            onSubmit={(event) => {
              event.preventDefault();
              void searchContact();
            }}
          >
            <Icon name="search" size={18} />

            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Buscar pelo username"
              aria-label="Buscar contatos"
            />

            <button
              type="submit"
              disabled={searchingContact || !query.trim()}
            >
              {searchingContact ? "Buscando..." : "Buscar"}
            </button>
          </form>

          {searchMessage && (
            <p className="error-message" role="status">
              {searchMessage}
            </p>
          )}

          <p className="section-label">Conversas</p>

          <div className="contact-list">
            {visibleContacts.length > 0 ? (
              visibleContacts.map((contact) => (
                <button
                  className={`contact-row ${conversationType === "individual" &&
                      contact.id === activeId
                      ? "active"
                      : ""
                    }`}
                  type="button"
                  key={contact.id}
                  onClick={() => handleSelectContact(contact.id)}
                >
                  <Avatar contact={contact} />

                  <span className="contact-copy">
                    <span>
                      <strong>{contact.name}</strong>
                      <time>{contact.time}</time>
                    </span>

                    <small>{contact.lastMessage}</small>
                  </span>
                </button>
              ))
            ) : (
              <p className="empty-state">
                {query.trim()
                  ? "Nenhuma conversa correspondente. Use Buscar para procurar um usuário pelo username."
                  : "Nenhuma conversa ainda"}
              </p>
            )}
          </div>

          <div className="group-section">
            <div className="group-section-header">
              <p className="section-label">Grupos</p>

              <button
                type="button"
                className="create-group-button"
                onClick={() => {
                  setCreateGroupError("");
                  setShowCreateGroup(true);
                }}
                title="Criar grupo"
                aria-label="Criar grupo"
              >
                <span>+</span>
              </button>
            </div>

            <div className="group-list">
              {loadingGroups ? (
                <p className="empty-state">Carregando grupos...</p>
              ) : groups.length > 0 ? (
                groups.map((group) => (
                  <button
                    type="button"
                    key={group.id}
                    className={`group-row ${conversationType === "group" &&
                        group.id === activeGroupId
                        ? "active"
                        : ""
                      }`}
                    onClick={() => handleSelectGroup(group.id)}
                  >
                    <span className="group-avatar">
                      {group.imageUrl ? (
                        <img src={group.imageUrl} alt="" />
                      ) : (
                        <Icon name="flower" size={20} />
                      )}
                    </span>

                    <span className="group-copy">
                      <strong>{group.name}</strong>
                      <small>
                        {group.members.length} participantes
                      </small>
                    </span>
                  </button>
                ))
              ) : (
                <p className="empty-state">Nenhum grupo ainda</p>
              )}
            </div>
          </div>
        </aside>

        <section className="conversation">
          <header className="conversation-header">
            <button
              className="icon-button back-button"
              type="button"
              onClick={() => setMobileConversation(false)}
              aria-label="Voltar para os contatos"
            >
              <Icon name="arrow" />
            </button>

            {conversationType === "individual" && activeContact ? (
              <>
                <Avatar contact={activeContact} />
                <strong>{activeContact.name}</strong>
              </>
            ) : conversationType === "group" && activeGroup ? (
              <button
                type="button"
                className="group-header-button"
                onClick={openGroupDetails}
                title="Ver detalhes do grupo"
              >
                <span className="group-avatar header-group-avatar">
                  {activeGroup.imageUrl ? (
                    <img src={activeGroup.imageUrl} alt="" />
                  ) : (
                    <Icon name="flower" size={20} />
                  )}
                </span>

                <span className="conversation-title">
                  <strong>{activeGroup.name}</strong>
                  <small>
                    {activeGroup.members.length} participantes
                  </small>
                </span>
              </button>
            ) : (
              <strong>Selecione uma conversa</strong>
            )}

            {hasActiveConversation && (
              <span className="encryption-label">
                <Icon name="lock" size={14} />
                Criptografia de ponta a ponta
              </span>
            )}
          </header>

          <div className="messages">
            {!hasActiveConversation ? (
              <p className="empty-state message-empty">
                Selecione uma conversa para começar.
              </p>
            ) : activeMessages.length === 0 ? (
              <p className="empty-state message-empty">
                {conversationType === "group" && loadingGroupMessages
                  ? "Carregando mensagens..."
                  : "Nenhuma mensagem aqui"}
              </p>
            ) : (
              activeMessages.map((message) => {
                const groupSender = activeGroup?.members.find(
                  (member) =>
                    member.id ===
                    (message as typeof message & { fromId?: string }).fromId,
                );

                const senderName =
                  (message as typeof message & { fromUsername?: string })
                    .fromUsername ??
                  groupSender?.name ??
                  "Participante";

                return (
                  <div
                    className={`message-row ${message.mine ? "mine" : "theirs"
                      }`}
                    key={message.id}
                  >
                    <div className="bubble">
                      {conversationType === "group" && !message.mine && (
                        <small className="group-sender">
                          {senderName}
                        </small>
                      )}

                      <p>{message.text}</p>

                      <span className="message-meta">
                        <time>{message.time}</time>

                        <MessageStatusView status={message.status} />

                        {conversationType === "individual" &&
                          message.status === "failed" && (
                            <button
                              type="button"
                              onClick={() => resend(message.id)}
                            >
                              Reenviar
                            </button>
                          )}
                      </span>
                    </div>
                  </div>
                );
              })
            )}

            <div ref={messageEndRef} />
          </div>

          {activeError && (
            <p className="error-message" role="alert">
              {activeError}
            </p>
          )}

          <form
            className="composer"
            onSubmit={
              conversationType === "group"
                ? sendGroupMessage
                : sendMessage
            }
          >
            <input
              value={activeDraft}
              onChange={(event) =>
                handleDraftChange(event.target.value)
              }
              placeholder={
                hasActiveConversation
                  ? "Escreva uma mensagem…"
                  : "Selecione uma conversa"
              }
              aria-label="Mensagem"
              disabled={!hasActiveConversation || activeSending}
            />

            <button
              type="submit"
              aria-label="Enviar mensagem"
              disabled={!canSend}
            >
              <Icon name="send" size={20} />
            </button>
          </form>
        </section>
      </section>

      {showCreateGroup && (
        <div
          className="group-modal-overlay"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              setShowCreateGroup(false);
            }
          }}
        >
          <form
            className="group-modal"
            onSubmit={handleCreateGroup}
          >
            <div className="group-modal-header">
              <div>
                <h2>Criar grupo</h2>
                <p>Adicione participantes à conversa.</p>
              </div>

              <button
                type="button"
                className="icon-button"
                onClick={() => setShowCreateGroup(false)}
                aria-label="Fechar"
              >
                ×
              </button>
            </div>

            <label htmlFor="group-name">Nome do grupo</label>

            <input
              id="group-name"
              value={newGroupName}
              onChange={(event) => setNewGroupName(event.target.value)}
              placeholder="Ex.: Projeto SafeChat"
              maxLength={80}
              required
            />

            <label htmlFor="group-users">Participantes</label>

            <textarea
              id="group-users"
              value={newGroupUsers}
              onChange={(event) => setNewGroupUsers(event.target.value)}
              placeholder={"Digite os usernames separados por vírgula.\nEx.: lucas, maria, joao"}
              rows={4}
              required
            />

            <small>
              Você será adicionado automaticamente ao grupo.
              Informe os usernames dos outros participantes.
            </small>

            {createGroupError && (
              <p className="error-message" role="alert">
                {createGroupError}
              </p>
            )}

            <div className="group-modal-actions">
              <button
                type="button"
                className="cancel-group-button"
                onClick={() => setShowCreateGroup(false)}
              >
                Cancelar
              </button>

              <button
                type="submit"
                className="confirm-group-button"
                disabled={
                  creatingGroup ||
                  !newGroupName.trim() ||
                  !newGroupUsers.trim()
                }
              >
                {creatingGroup ? "Criando..." : "Criar grupo"}
              </button>
            </div>
          </form>
        </div>
      )}

      {showGroupDetails && activeGroup && (
        <div
          className="group-modal-overlay"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              setShowGroupDetails(false);
            }
          }}
        >
          <div className="group-modal group-details-modal">
            <div className="group-modal-header">
              <div>
                <h2>Detalhes do grupo</h2>
                <p>Informações e participantes.</p>
              </div>

              <button
                type="button"
                className="icon-button"
                onClick={() => setShowGroupDetails(false)}
                aria-label="Fechar"
              >
                ×
              </button>
            </div>

            <div className="group-details-profile">
              <span className="group-avatar group-details-avatar">
                {activeGroup.imageUrl ? (
                  <img src={activeGroup.imageUrl} alt="" />
                ) : (
                  <Icon name="flower" size={28} />
                )}
              </span>

              <div>
                <strong>{activeGroup.name}</strong>
                <small>
                  Criado por{" "}
                  {activeGroup.members.find(
                    (member) => member.id === activeGroup.createdById,
                  )?.name ?? "Criador do grupo"}
                </small>
              </div>
            </div>

            {isGroupCreator && (
              <form onSubmit={handleUpdateGroup} className="group-admin-form">
                <h3>Editar grupo</h3>

                <label htmlFor="edit-group-name">Nome</label>
                <input
                  id="edit-group-name"
                  value={editGroupName}
                  onChange={(event) =>
                    setEditGroupName(event.target.value)
                  }
                  maxLength={80}
                  required
                />
                
                <div className="group-image-picker">
                  <input
                    id="edit-group-image"
                    className="group-image-input"
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={(event) => {
                      const file = event.target.files?.[0] ?? null;

                      if (!file) {
                        setSelectedGroupImage(null);
                        return;
                      }

                      if (file.size > 5 * 1024 * 1024) {
                        setGroupActionError(
                          "A imagem deve ter no máximo 5 MB.",
                        );
                        event.target.value = "";
                        return;
                      }

                      setGroupActionError("");
                      setSelectedGroupImage(file);
                    }}
                  />

                  <label
                    htmlFor="edit-group-image"
                    className="group-image-button"
                  >
                    Selecionar imagem
                  </label>

                  <span className="group-image-filename">
                    {selectedGroupImage?.name ?? "Nenhum arquivo selecionado"}
                  </span>
                </div>

                <small>
                  Formatos aceitos: JPG, PNG e WEBP. Tamanho máximo: 5 MB.
                </small>


                <button
                  type="submit"
                  className="confirm-group-button"
                  disabled={
                    groupActionLoading ||
                    !editGroupName.trim()
                  }
                >
                  Salvar alterações
                </button>
              </form>
            )}

            <div className="group-participants">
              <h3>
                Participantes ({activeGroup.members.length})
              </h3>

              {activeGroup.members.map((member) => (
                <div className="group-participant" key={member.id}>
                  <div className="group-participant-info">
                    <strong>{member.name}</strong>
                    <small>@{member.username}</small>
                  </div>

                  {member.id === activeGroup.createdById ? (
                    <span className="group-owner-label">Criador</span>
                  ) : isGroupCreator ? (
                    <button
                      type="button"
                      className="remove-member-button"
                      disabled={groupActionLoading}
                      onClick={() =>
                        void handleRemoveMember(
                          member.id,
                          member.username,
                        )
                      }
                    >
                      Remover
                    </button>
                  ) : null}
                </div>
              ))}
            </div>

            {isGroupCreator && (
              <form onSubmit={handleAddMembers} className="group-admin-form">
                <h3>Adicionar participantes</h3>

                <label htmlFor="new-group-members">
                  Usernames
                </label>

                <textarea
                  id="new-group-members"
                  value={newMembers}
                  onChange={(event) =>
                    setNewMembers(event.target.value)
                  }
                  placeholder={"Separe os usernames por vírgula.\nEx.: maria, joao"}
                  rows={3}
                />

                <button
                  type="submit"
                  className="confirm-group-button"
                  disabled={
                    groupActionLoading ||
                    !newMembers.trim()
                  }
                >
                  Adicionar
                </button>
              </form>
            )}

            {groupActionError && (
              <p className="error-message" role="alert">
                {groupActionError}
              </p>
            )}

            <div className="group-modal-actions">
              <button
                type="button"
                className="cancel-group-button"
                onClick={() => setShowGroupDetails(false)}
              >
                Fechar
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}