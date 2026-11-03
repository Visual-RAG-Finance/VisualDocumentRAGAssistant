import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useRef, useState } from "react";

import { readEventStream, retryQuestion, sendQuestion } from "@/services/chatStream";
import type { Citation, ClosestDocument, Conversation, Message } from "@/types/api";

export interface ActiveAnswer {
  conversationId: string;
  /** Shown until the backend confirms it saved the question. Null when retrying. */
  pendingQuestion: string | null;
  text: string;
  citations: Citation[];
  notCovered: { message: string; closestDocuments: ClosestDocument[] } | null;
}

/** Streams one answer at a time. Returns false if the question never reached the backend. */
export function useAnswerStream(viewedConversationId: string | undefined) {
  const queryClient = useQueryClient();
  const [answer, setAnswer] = useState<ActiveAnswer | null>(null);
  const activeRef = useRef<{ conversationId: string; controller: AbortController } | null>(null);

  const refresh = useCallback(
    async (conversationId: string) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["conversation", conversationId] }),
        queryClient.invalidateQueries({ queryKey: ["conversations"] }),
      ]);
    },
    [queryClient],
  );

  const appendMessage = useCallback(
    (conversationId: string, message: Message) => {
      queryClient.setQueryData<Conversation>(["conversation", conversationId], (current) => {
        // A page load can already have returned this message, since it was saved before this event.
        const others = (current?.messages ?? []).filter((item) => item.id !== message.id);
        return {
          id: conversationId,
          title: current?.title ?? null,
          collection_id: current?.collection_id ?? null,
          updated_at: message.created_at,
          messages: [...others, message],
        };
      });
    },
    [queryClient],
  );

  const run = useCallback(
    async (
      conversationId: string,
      question: string | null,
      open: (signal: AbortSignal) => Promise<Response>,
    ): Promise<boolean> => {
      const controller = new AbortController();
      activeRef.current = { conversationId, controller };
      setAnswer({
        conversationId,
        pendingQuestion: question,
        text: "",
        citations: [],
        notCovered: null,
      });

      let started = false;
      let finished = false;
      try {
        const response = await open(controller.signal);
        await readEventStream(response, (item) => {
          switch (item.event) {
            case "start":
              started = true;
              if (question !== null) {
                appendMessage(conversationId, {
                  id: item.data.user_message_id,
                  role: "user",
                  content: question,
                  evidence_status: null,
                  citations: [],
                  closest_documents: [],
                  created_at: new Date().toISOString(),
                });
              }
              setAnswer((current) => current && { ...current, pendingQuestion: null });
              void queryClient.invalidateQueries({ queryKey: ["conversations"] });
              break;
            case "token":
              setAnswer((current) => current && { ...current, text: current.text + item.data.text });
              break;
            case "citations":
              setAnswer((current) => current && { ...current, citations: item.data.citations });
              break;
            case "not_covered":
              setAnswer(
                (current) =>
                  current && {
                    ...current,
                    text: "",
                    citations: [],
                    notCovered: {
                      message: item.data.message,
                      closestDocuments: item.data.closest_documents,
                    },
                  },
              );
              break;
            case "done":
              finished = true;
              // Both updates render together, so the answer never appears twice.
              appendMessage(conversationId, item.data.message);
              setAnswer(null);
              break;
            case "error":
              break;
          }
        });
      } catch {
        // Handled below: an unfinished answer leaves the saved question without a reply.
      }

      const stillActive = activeRef.current?.controller === controller;
      if (stillActive) activeRef.current = null;
      await refresh(conversationId).catch(() => undefined);
      // After an error or lost connection, the refreshed conversation ends with the question,
      // which the page shows as an unanswered question with Try again.
      if (stillActive && !finished) setAnswer(null);
      // Leaving the conversation isn't a failed send, even if it happened before "start".
      return started || controller.signal.aborted;
    },
    [appendMessage, queryClient, refresh],
  );

  const send = useCallback(
    (conversationId: string, question: string) =>
      run(conversationId, question, (signal) => sendQuestion(conversationId, question, signal)),
    [run],
  );

  const retry = useCallback(
    (conversationId: string, messageId: string) =>
      run(conversationId, null, (signal) => retryQuestion(messageId, signal)),
    [run],
  );

  // Leaving a conversation stops its answer. The saved question stays and can be retried.
  useEffect(
    () => () => {
      const active = activeRef.current;
      if (active && active.conversationId === viewedConversationId) {
        active.controller.abort();
        activeRef.current = null;
        setAnswer(null);
      }
    },
    [viewedConversationId],
  );

  return { answer, send, retry };
}
