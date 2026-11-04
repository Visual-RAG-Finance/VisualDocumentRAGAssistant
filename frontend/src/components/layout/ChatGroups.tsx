import { useState } from "react";
import { Link, useMatch } from "react-router";

import { ConversationItem } from "@/components/layout/ConversationItem";
import { cn } from "@/lib/utils";
import { useCollections, useConversations } from "@/services/queries";
import type { ConversationSummary } from "@/types/api";

const CHATS_BEFORE_SHOW_MORE = 5;
const CLOSED_GROUPS_KEY = "sidebar-closed-groups";
const ALL_DOCUMENTS = "all-documents";

// A per-browser convenience, so a failed read or write just means every group starts open.
function readClosedGroups(): Set<string> {
  try {
    return new Set(JSON.parse(localStorage.getItem(CLOSED_GROUPS_KEY) ?? "[]") as string[]);
  } catch {
    return new Set();
  }
}

function writeClosedGroups(groups: Set<string>): void {
  try {
    localStorage.setItem(CLOSED_GROUPS_KEY, JSON.stringify([...groups]));
  } catch {
    // The choice then lasts only until the next page load.
  }
}

interface ChatGroupData {
  key: string;
  name: string;
  newChatPath: string;
  chats: ConversationSummary[];
}

function ChatGroup({
  group,
  closed,
  activeChatId,
  onToggle,
}: {
  group: ChatGroupData;
  closed: boolean;
  activeChatId: string | undefined;
  onToggle: () => void;
}) {
  const [showAll, setShowAll] = useState(false);
  const activeIndex = group.chats.findIndex((chat) => chat.id === activeChatId);
  // The group with the open chat stays open, and that chat stays visible.
  const isOpen = !closed || activeIndex >= 0;
  const expanded = showAll || activeIndex >= CHATS_BEFORE_SHOW_MORE;
  const visibleChats = expanded ? group.chats : group.chats.slice(0, CHATS_BEFORE_SHOW_MORE);
  const hiddenCount = group.chats.length - CHATS_BEFORE_SHOW_MORE;

  return (
    <div className="group/chats flex flex-col gap-0.5">
      <div className="relative">
        <button
          type="button"
          aria-expanded={isOpen}
          title={group.name}
          onClick={onToggle}
          className="flex h-[30px] w-full items-center gap-1.5 rounded-md pr-8 pl-1 text-left text-[13px] font-semibold text-ink hover:bg-bg-bubble max-lg:h-10"
        >
          <span
            aria-hidden="true"
            className={cn(
              "w-3 shrink-0 text-center text-[10px] text-muted transition-transform duration-200 ease-standard",
              isOpen && "rotate-90",
            )}
          >
            ▸
          </span>
          <span className="min-w-0 flex-1 truncate">{group.name}</span>
          {!isOpen && (
            <span className="animate-fade-in text-xs font-normal text-muted">
              <span className="sr-only">, chats: </span>
              {group.chats.length}
            </span>
          )}
        </button>
        <Link
          to={group.newChatPath}
          aria-label={`New chat in ${group.name}`}
          title={`New chat in ${group.name}`}
          className="absolute top-0.5 right-1 flex size-[26px] max-lg:top-1.5 max-lg:size-7 items-center justify-center rounded-md text-sm text-ink opacity-0 group-focus-within/chats:opacity-100 group-hover/chats:opacity-100 hover:bg-bg-selected focus-visible:opacity-100 touch:opacity-100"
        >
          +
        </Link>
      </div>

      {/* A grid row can animate to its content's height, which a plain height can't do. */}
      <div
        aria-hidden={!isOpen}
        inert={!isOpen}
        className={cn(
          "grid transition-[grid-template-rows] duration-200 ease-standard",
          isOpen ? "grid-rows-[1fr]" : "grid-rows-[0fr]",
        )}
      >
        <ul className="flex min-h-0 flex-col gap-0.5 overflow-hidden pl-3">
          {group.chats.length === 0 && (
            <li className="flex h-7 items-center px-2.5 text-xs text-muted">No chats yet</li>
          )}
          {visibleChats.map((chat) => (
            <ConversationItem key={chat.id} conversation={chat} />
          ))}
          {hiddenCount > 0 && activeIndex < CHATS_BEFORE_SHOW_MORE && (
            <li>
              <button
                type="button"
                className="h-7 px-2.5 text-xs text-muted hover:text-ink"
                onClick={() => setShowAll((current) => !current)}
              >
                {showAll ? "Show less" : `Show ${hiddenCount} more`}
              </button>
            </li>
          )}
        </ul>
      </div>
    </div>
  );
}

/**
 * Every collection with its chats. All documents is first, then collections by most recent use,
 * then collections with no chats yet.
 */
export function ChatGroups() {
  const conversations = useConversations();
  const collections = useCollections();
  const activeChatId = useMatch("/chat/:conversationId")?.params.conversationId;
  const [closedGroups, setClosedGroups] = useState(readClosedGroups);

  function toggle(key: string) {
    setClosedGroups((current) => {
      const next = new Set(current);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      writeClosedGroups(next);
      return next;
    });
  }

  // Waiting for names avoids groups appearing with a placeholder name and then changing.
  if (conversations.isPending || collections.isPending) {
    return <p className="px-2.5 py-2 text-[13px] text-muted">Loading…</p>;
  }
  if (conversations.isError) {
    return (
      <div className="px-2.5 py-2 text-[13px] text-muted">
        <p>Couldn't load conversations.</p>
        <button
          type="button"
          className="mt-1 text-ink underline"
          onClick={() => void conversations.refetch()}
        >
          Try again
        </button>
      </div>
    );
  }

  const groups = new Map<string, ChatGroupData>();
  function groupFor(collectionId: string | null): ChatGroupData {
    const key = collectionId ?? ALL_DOCUMENTS;
    let group = groups.get(key);
    if (!group) {
      const collection = collections.data?.items.find((item) => item.id === collectionId);
      group = {
        key,
        name: collectionId ? (collection?.name ?? "Collection") : "All documents",
        newChatPath: collectionId ? `/chat?collection=${collectionId}` : "/chat",
        chats: [],
      };
      groups.set(key, group);
    }
    return group;
  }

  // Map keeps insertion order. The API returns chats newest first, so this gives the group order.
  groupFor(null);
  for (const chat of conversations.data.items) groupFor(chat.collection_id).chats.push(chat);
  for (const collection of collections.data?.items ?? []) groupFor(collection.id);

  return (
    <div className="flex flex-col gap-2">
      {[...groups.values()].map((group) => (
        <ChatGroup
          key={group.key}
          group={group}
          closed={closedGroups.has(group.key)}
          activeChatId={activeChatId}
          onToggle={() => toggle(group.key)}
        />
      ))}
    </div>
  );
}
