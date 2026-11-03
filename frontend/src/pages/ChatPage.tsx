import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router";

import {
  AssistantUnavailable,
  GroundedAnswer,
  NotCoveredAnswer,
  UserBubble,
} from "@/components/chat/ChatMessages";
import { Composer } from "@/components/chat/Composer";
import { PageHeader } from "@/components/layout/PageHeader";
import { SourcePanel } from "@/components/source/SourcePanel";
import { Button } from "@/components/ui/button";
import { api, ApiError } from "@/services/api";
import { useConversation, useConversations, useScope } from "@/services/queries";
import { useAnswerStream, type ActiveAnswer } from "@/services/useAnswerStream";
import type { Message } from "@/types/api";

function parseSourceParam(value: string | null) {
  const separator = value?.lastIndexOf(".") ?? -1;
  if (!value || separator < 0) return null;
  return { messageId: value.slice(0, separator), position: Number(value.slice(separator + 1)) };
}

function ScopeLine() {
  const scope = useScope();

  if (scope.isPending) return <p className="text-xs text-muted">Loading your documents…</p>;
  if (scope.isError) return <p className="text-xs text-muted">Couldn't load your documents.</p>;

  return (
    <p className="rounded-full border border-border px-3 py-1.5 text-xs text-muted">
      Searching {scope.data.shared_documents} shared documents and {scope.data.private_documents} of
      yours
    </p>
  );
}

function Greeting() {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-2.5 pb-20">
      <h2 className="text-[26px] font-semibold text-ink">What would you like to know?</h2>
      <p className="text-sm text-muted">
        Ask about your documents. Every answer shows the page it came from.
      </p>
      <ScopeLine />
    </div>
  );
}

function SavedMessage({
  message,
  activePosition,
  onOpenCitation,
}: {
  message: Message;
  activePosition: number | null;
  onOpenCitation: (position: number) => void;
}) {
  if (message.role === "user") return <UserBubble content={message.content} />;
  if (message.evidence_status === "not_covered") {
    return (
      <NotCoveredAnswer message={message.content} closestDocuments={message.closest_documents} />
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

function AnswerInProgress({ answer, lastMessage }: { answer: ActiveAnswer; lastMessage?: Message }) {
  // A page load can return the saved question before the stream's "start" event arrives.
  const questionShown = lastMessage?.role === "user" && lastMessage.content === answer.pendingQuestion;

  return (
    <>
      {answer.pendingQuestion !== null && !questionShown && (
        <UserBubble content={answer.pendingQuestion} />
      )}
      {answer.notCovered ? (
        <NotCoveredAnswer
          message={answer.notCovered.message}
          closestDocuments={answer.notCovered.closestDocuments}
        />
      ) : answer.text ? (
        <GroundedAnswer text={answer.text} citations={answer.citations} />
      ) : (
        <p role="status" className="text-sm text-muted">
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
  const threadRef = useRef<HTMLDivElement>(null);
  const [searchParams, setSearchParams] = useSearchParams();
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

  async function handleSubmit() {
    const question = draft.trim();
    setDraft("");
    setSendFailed(false);

    let targetId = conversationId;
    if (!targetId) {
      setCreating(true);
      try {
        targetId = (await api.createConversation()).id;
        void queryClient.invalidateQueries({ queryKey: ["conversations"] });
        void navigate(`/chat/${targetId}`);
      } catch {
        setDraft(question);
        setSendFailed(true);
        return;
      } finally {
        setCreating(false);
      }
    }

    const saved = await send(targetId, question);
    if (!saved) {
      // The question never reached the backend, so give it back instead of losing it.
      setDraft((current) => current || question);
      setSendFailed(true);
    }
  }

  function renderContent() {
    if (!conversationId) return <Greeting />;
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
      <div ref={threadRef} className="flex-1 overflow-y-auto px-4 pt-12 pb-6">
        <div role="log" className="mx-auto flex w-[680px] max-w-full flex-col gap-8">
          {messages.map((message) => (
            <SavedMessage
              key={message.id}
              message={message}
              activePosition={
                openCitation && openSource?.messageId === message.id ? openSource.position : null
              }
              onOpenCitation={(position) => setSearchParams({ source: `${message.id}.${position}` })}
            />
          ))}
          {activeAnswer ? (
            <AnswerInProgress answer={activeAnswer} lastMessage={lastMessage} />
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
        <PageHeader title={title} />
        {renderContent()}
        {!conversationMissing && (
          <div className="flex shrink-0 flex-col items-center gap-2 px-4 pb-7">
            {sendFailed && (
              <p role="alert" className="text-[13px] text-ink">
                Your question wasn't sent. Try again.
              </p>
            )}
            <Composer
              value={draft}
              onChange={setDraft}
              onSubmit={() => void handleSubmit()}
              disabled={busy}
            />
          </div>
        )}
      </div>
      {openCitation && <SourcePanel citation={openCitation} onClose={closeSource} />}
    </div>
  );
}
