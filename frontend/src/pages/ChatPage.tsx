import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router";

import {
  AssistantUnavailable,
  GroundedAnswer,
  NotCoveredAnswer,
  UserBubble,
} from "@/components/chat/ChatMessages";
import { Composer } from "@/components/chat/Composer";
import { CollectionDialog } from "@/components/collections/CollectionDialog";
import { ScopeControl, StartScreen } from "@/components/collections/StartScreen";
import { PageHeader } from "@/components/layout/PageHeader";
import { SourcePanel } from "@/components/source/SourcePanel";
import { Button, buttonVariants } from "@/components/ui/button";
import { api, ApiError } from "@/services/api";
import { useCollection, useConversation, useConversations } from "@/services/queries";
import { useAnswerStream, type ActiveAnswer } from "@/services/useAnswerStream";
import type { Conversation, Message } from "@/types/api";

function parseSourceParam(value: string | null) {
  const separator = value?.lastIndexOf(".") ?? -1;
  if (!value || separator < 0) return null;
  return { messageId: value.slice(0, separator), position: Number(value.slice(separator + 1)) };
}

const NEW_MESSAGE_MS = 2000;

function SavedMessage({
  message,
  activePosition,
  onOpenCitation,
  onSearchAll,
  searchAllDisabled,
}: {
  message: Message;
  activePosition: number | null;
  onOpenCitation: (position: number) => void;
  onSearchAll?: () => void;
  searchAllDisabled: boolean;
}) {
  if (message.role === "user") {
    // Only a question just asked animates, not every question when reopening a chat.
    const isNew = Date.now() - Date.parse(message.created_at) < NEW_MESSAGE_MS;
    return <UserBubble content={message.content} isNew={isNew} />;
  }
  if (message.evidence_status === "not_covered") {
    return (
      <NotCoveredAnswer
        message={message.content}
        closestDocuments={message.closest_documents}
        onSearchAll={onSearchAll}
        searchAllDisabled={searchAllDisabled}
      />
    );
  }
  return (
    <GroundedAnswer
      text={message.content}
      citations={message.citations}
      activePosition={activePosition}
      onOpenCitation={onOpenCitation}
    />
  );
}

function AnswerInProgress({
  answer,
  lastMessage,
  inCollection,
}: {
  answer: ActiveAnswer;
  lastMessage?: Message;
  inCollection: boolean;
}) {
  // A page load can return the saved question before the stream's "start" event arrives.
  const questionShown = lastMessage?.role === "user" && lastMessage.content === answer.pendingQuestion;

  return (
    <>
      {answer.pendingQuestion !== null && !questionShown && (
        <UserBubble content={answer.pendingQuestion} />
      )}
      {answer.notCovered ? (
        <div className="animate-rise-in">
          <NotCoveredAnswer
            message={answer.notCovered.message}
            closestDocuments={answer.notCovered.closestDocuments}
            // Disabled until the answer finishes. Then the saved message offers the same action.
            onSearchAll={inCollection ? () => undefined : undefined}
            searchAllDisabled
          />
        </div>
      ) : answer.text ? (
        <GroundedAnswer text={answer.text} citations={answer.citations} />
      ) : (
        <p role="status" className="animate-pulse text-sm text-muted">
          Searching your documents…
        </p>
      )}
    </>
  );
}

function CenteredState({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-3 pb-20">
      <p className="text-sm text-muted">{title}</p>
      {children}
    </div>
  );
}

export function ChatPage() {
  const { conversationId } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const conversations = useConversations();
  const conversation = useConversation(conversationId);
  const { answer, send, retry } = useAnswerStream(conversationId);
  const [draft, setDraft] = useState("");
  const [creating, setCreating] = useState(false);
  const [sendFailed, setSendFailed] = useState(false);
  const [editingCollection, setEditingCollection] = useState(false);
  const threadRef = useRef<HTMLDivElement>(null);
  const [searchParams, setSearchParams] = useSearchParams();
  // A new chat takes its scope from the URL. An existing one keeps the scope it was created with.
  const scopeId = conversationId
    ? (conversation.data?.collection_id ?? null)
    : searchParams.get("collection");
  const collection = useCollection(scopeId);
  const collectionMissing =
    !conversationId && collection.error instanceof ApiError && collection.error.status === 404;
  const collectionNotReady = collection.data !== undefined && collection.data.ready_document_count === 0;
  const openSource = parseSourceParam(searchParams.get("source"));

  const activeAnswer = answer?.conversationId === conversationId ? answer : null;
  const messages = conversation.data?.messages ?? [];
  const lastMessage = messages.at(-1);
  const summary = conversations.data?.items.find((item) => item.id === conversationId);
  const title = conversationId ? (summary?.title ?? conversation.data?.title ?? "Chat") : "New chat";
  const busy = creating || answer !== null;
  const conversationMissing =
    conversation.error instanceof ApiError && conversation.error.status === 404;
  const openCitation = messages
    .find((message) => message.id === openSource?.messageId)
    ?.citations.find((citation) => citation.position === openSource?.position && citation.available);

  // The open source is in the URL, so a reload keeps it and Back closes it.
  function closeSource() {
    setSearchParams({});
  }

  useEffect(() => {
    if (!openCitation) return;
    function handleKeyDown(event: KeyboardEvent) {
      // Esc closes a dialog first, if one is open.
      if (event.key === "Escape" && !document.querySelector('[role="dialog"]')) {
        setSearchParams({});
      }
    }
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [openCitation, setSearchParams]);

  // Keep the newest text visible while reading the end of the thread.
  const contentLength = messages.length + (activeAnswer?.text.length ?? 0);
  useEffect(() => {
    const thread = threadRef.current;
    if (thread) thread.scrollTop = thread.scrollHeight;
  }, [conversationId, contentLength]);

  useEffect(() => setSendFailed(false), [conversationId]);

  /** Creates a conversation with this scope and opens it. Returns null if that failed. */
  async function openNewConversation(collectionId: string | null): Promise<string | null> {
    setCreating(true);
    try {
      const created = await api.createConversation(collectionId);
      queryClient.setQueryData<Conversation>(["conversation", created.id], {
        ...created,
        messages: [],
      });
      void queryClient.invalidateQueries({ queryKey: ["conversations"] });
      void navigate(`/chat/${created.id}`);
      return created.id;
    } catch {
      return null;
    } finally {
      setCreating(false);
    }
  }

  async function ask(question: string, existingConversationId: string | undefined, scope: string | null) {
    setSendFailed(false);
    const targetId = existingConversationId ?? (await openNewConversation(scope));
    const saved = targetId !== null && (await send(targetId, question));
    if (!saved) {
      // The question never reached the backend, so give it back instead of losing it.
      setDraft((current) => current || question);
      setSendFailed(true);
    }
  }

  function handleSubmit() {
    const question = draft.trim();
    setDraft("");
    void ask(question, conversationId, scopeId);
  }

  function selectScope(collectionId: string | null) {
    setSearchParams(collectionId ? { collection: collectionId } : {});
  }

  function renderComposer(footer?: React.ReactNode) {
    return (
      <div className="flex shrink-0 flex-col items-center gap-2">
        {sendFailed && (
          <p role="alert" className="text-[13px] text-ink">
            Your question wasn't sent. Try again.
          </p>
        )}
        {collectionNotReady && (
          <div className="flex items-center gap-3 text-[13px] text-muted">
            {collection.data?.document_count === 0
              ? "This collection has no documents yet."
              : "This collection's documents aren't ready yet."}
            <Button variant="secondary" size="sm" onClick={() => setEditingCollection(true)}>
              {collection.data?.document_count === 0 ? "Add documents" : "Edit collection"}
            </Button>
          </div>
        )}
        <Composer
          value={draft}
          onChange={setDraft}
          onSubmit={handleSubmit}
          disabled={busy || collectionNotReady}
          footer={footer}
        />
      </div>
    );
  }

  function renderContent() {
    if (collectionMissing) {
      return (
        <CenteredState title="This collection doesn't exist or was deleted.">
          <Link to="/chat" className={buttonVariants({ variant: "secondary" })}>
            Start a new chat
          </Link>
        </CenteredState>
      );
    }
    if (!conversationId) {
      return (
        <StartScreen
          selected={collection.data}
          onSelect={selectScope}
          composer={renderComposer(
            <ScopeControl selected={collection.data} onSelect={selectScope} />,
          )}
        />
      );
    }
    if (conversation.isError && !activeAnswer) {
      if (conversationMissing) {
        return <CenteredState title="This conversation doesn't exist or was deleted." />;
      }
      return (
        <CenteredState title="Couldn't load this conversation.">
          <Button
            variant="secondary"
            className="px-4"
            onClick={() => void conversation.refetch()}
          >
            Try again
          </Button>
        </CenteredState>
      );
    }
    if (conversation.isPending && !activeAnswer) return <CenteredState title="Loading…" />;

    return (
      <div ref={threadRef} className="flex-1 overflow-y-auto px-4 pt-6 pb-6 md:pt-12">
        <div
          // Switching chats fades the new one in. New messages in this chat keep the rest in place.
          key={conversationId}
          role="log"
          className="mx-auto flex w-[680px] max-w-full animate-fade-in flex-col gap-8"
        >
          {messages.map((message, index) => (
            <SavedMessage
              key={message.id}
              message={message}
              onSearchAll={
                scopeId && messages[index - 1]?.role === "user"
                  ? () => void ask(messages[index - 1]!.content, undefined, null)
                  : undefined
              }
              searchAllDisabled={busy}
              activePosition={
                openCitation && openSource?.messageId === message.id ? openSource.position : null
              }
              onOpenCitation={(position) => setSearchParams({ source: `${message.id}.${position}` })}
            />
          ))}
          {activeAnswer ? (
            <AnswerInProgress
              answer={activeAnswer}
              lastMessage={lastMessage}
              inCollection={scopeId !== null}
            />
          ) : (
            lastMessage?.role === "user" && (
              <AssistantUnavailable
                onRetry={() => void retry(conversationId, lastMessage.id)}
              />
            )
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full min-w-0">
      <div className="flex min-w-0 flex-1 flex-col">
        <PageHeader
          title={title}
          actions={
            conversationId &&
            !conversationMissing && (
              <span className="max-w-28 shrink-0 truncate rounded-full border border-border px-3 py-1 text-xs sm:max-w-60 text-muted">
                {collection.data?.name ?? (scopeId ? "Collection" : "All documents")}
              </span>
            )
          }
        />
        {renderContent()}
        {conversationId && !conversationMissing && (
          <div className="px-4 pb-4 md:pb-7">{renderComposer()}</div>
        )}
      </div>
      <SourcePanel citation={openCitation ?? null} onClose={closeSource} />
      <CollectionDialog
        open={editingCollection}
        collection={collection.data ?? null}
        onOpenChange={setEditingCollection}
      />
    </div>
  );
}
