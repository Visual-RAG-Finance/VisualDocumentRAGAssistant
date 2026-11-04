import * as DialogPrimitive from "@radix-ui/react-dialog";
import type { MouseEvent } from "react";
import { Outlet, useLocation } from "react-router";

import { Sidebar } from "@/components/layout/Sidebar";
import { SidebarProvider, useSidebar } from "@/components/layout/SidebarContext";
import { cn } from "@/lib/utils";

function SidebarDrawer() {
  const { isOpen, setOpen } = useSidebar();

  // Following any link closes the drawer, even one to the page already showing.
  function closeOnLink(event: MouseEvent) {
    if ((event.target as Element).closest("a")) setOpen(false);
  }

  return (
    <DialogPrimitive.Root open={isOpen} onOpenChange={setOpen}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-40 bg-scrim data-[state=closed]:animate-fade-out data-[state=open]:animate-fade-in" />
        <DialogPrimitive.Content
          aria-describedby={undefined}
          className="fixed inset-y-0 left-0 z-40 w-[300px] max-w-[85vw] outline-none data-[state=closed]:animate-drawer-out data-[state=open]:animate-drawer-in"
          onClick={closeOnLink}
        >
          <DialogPrimitive.Title className="sr-only">Menu</DialogPrimitive.Title>
          <Sidebar className="w-full border-r-0" />
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

/** Stays mounted while collapsed, so its width can animate both ways. */
function CollapsibleSidebar() {
  const { isOpen } = useSidebar();

  return (
    <div
      aria-hidden={!isOpen}
      inert={!isOpen}
      className={cn(
        "h-full shrink-0 overflow-hidden transition-[width,visibility] duration-200 ease-standard",
        isOpen ? "visible w-[260px]" : "invisible w-0",
      )}
    >
      <Sidebar />
    </div>
  );
}

function ShellLayout() {
  const { isDesktop } = useSidebar();
  // Only the top section restarts the fade. Moving between chats keeps the page, and its answer
  // stream, in place.
  const section = useLocation().pathname.split("/")[1];

  return (
    <div className="flex h-full">
      {isDesktop ? <CollapsibleSidebar /> : <SidebarDrawer />}
      <main className="flex h-full min-w-0 flex-1 flex-col">
        <div key={section} className="flex h-full min-h-0 animate-fade-in flex-col">
          <Outlet />
        </div>
      </main>
    </div>
  );
}

export function AppShell() {
  return (
    <SidebarProvider>
      <ShellLayout />
    </SidebarProvider>
  );
}
