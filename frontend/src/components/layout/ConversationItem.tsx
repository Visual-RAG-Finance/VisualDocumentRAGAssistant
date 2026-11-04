import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { NavLink, useMatch, useNavigate } from "react-router";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { api } from "@/services/api";
import type { ConversationSummary } from "@/types/api";

export function ConversationItem({ conversation }: { conversation: ConversationSummary }) {
  const title = conversation.title ?? "New chat";
  const [confirmOpen, setConfirmOpen] = useState(false);
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  // The sidebar sits outside the chat route, so useParams can't see the open conversation.
  const isOpen = useMatch(`/chat/${conversation.id}`) !== null;

  const deleteConversation = useMutation({
    mutationFn: () => api.deleteConversation(conversation.id),
    onSuccess: async () => {
      setConfirmOpen(false);
      if (isOpen) await navigate("/chat");
      queryClient.removeQueries({ queryKey: ["conversation", conversation.id] });
      await queryClient.invalidateQueries({ queryKey: ["conversations"] });
    },
  });

  return (
    <li className="group relative animate-fade-in">
      <NavLink
        to={`/chat/${conversation.id}`}
        className={({ isActive }) =>
          cn(
            "flex h-[34px] items-center rounded-md pr-8 pl-2.5 text-[13px] max-lg:h-10",
            isActive ? "bg-bg-selected text-ink" : "text-ink-soft",
          )
        }
      >
        <span title={title} className="truncate">
          {title}
        </span>
      </NavLink>

      {/* modal={false} so the menu doesn't block the dialog that opens from it. */}
      <DropdownMenu modal={false}>
        <DropdownMenuTrigger
          aria-label={`Options for ${title}`}
          className="absolute top-1 right-1 size-[26px] rounded-md text-ink opacity-0 group-focus-within:opacity-100 group-hover:opacity-100 hover:bg-bg-bubble focus-visible:opacity-100 data-[state=open]:opacity-100 max-lg:top-1.5 max-lg:size-7 touch:opacity-100"
        >
          ⋯
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start">
          <DropdownMenuItem onSelect={() => setConfirmOpen(true)}>Delete</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <Dialog
        open={confirmOpen}
        onOpenChange={(open) => {
          setConfirmOpen(open);
          if (!open) deleteConversation.reset();
        }}
      >
        <DialogContent>
          <DialogTitle>Delete this conversation?</DialogTitle>
          <DialogDescription>
            Its messages will be removed. Your uploaded documents are not affected.
          </DialogDescription>
          {deleteConversation.isError && (
            <p role="alert" className="text-[13px] text-ink">
              Couldn't delete this conversation. Try again.
            </p>
          )}
          <div className="mt-4 flex justify-end gap-2">
            <DialogClose asChild>
              <Button variant="secondary" className="px-4">
                Cancel
              </Button>
            </DialogClose>
            <Button
              className="px-4"
              disabled={deleteConversation.isPending}
              onClick={() => deleteConversation.mutate()}
            >
              Delete
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </li>
  );
}
