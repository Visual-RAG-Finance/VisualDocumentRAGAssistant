import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";

const DESKTOP_QUERY = "(min-width: 1024px)";
const SIDEBAR_OPEN_KEY = "sidebar-open";

function subscribeToWidth(onChange: () => void): () => void {
  const query = window.matchMedia(DESKTOP_QUERY);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

function useIsDesktop(): boolean {
  return useSyncExternalStore(subscribeToWidth, () => window.matchMedia(DESKTOP_QUERY).matches);
}

// A per-browser convenience, so a failed read or write just means the sidebar starts open.
function readDesktopOpen(): boolean {
  try {
    return localStorage.getItem(SIDEBAR_OPEN_KEY) !== "false";
  } catch {
    return true;
  }
}

function writeDesktopOpen(open: boolean): void {
  try {
    localStorage.setItem(SIDEBAR_OPEN_KEY, String(open));
  } catch {
    // The choice then lasts only until the next page load.
  }
}

interface SidebarState {
  /** On desktop the sidebar sits beside the page. Smaller screens show it as a drawer. */
  isDesktop: boolean;
  isOpen: boolean;
  setOpen: (open: boolean) => void;
}

// The default suits components rendered on their own, such as in tests.
const SidebarContext = createContext<SidebarState>({
  isDesktop: true,
  isOpen: true,
  setOpen: () => undefined,
});

export function SidebarProvider({ children }: { children: ReactNode }) {
  const isDesktop = useIsDesktop();
  const [desktopOpen, setDesktopOpen] = useState(readDesktopOpen);
  // The drawer always starts closed, so it never covers the page on arrival.
  const [drawerOpen, setDrawerOpen] = useState(false);

  const setOpen = useCallback(
    (open: boolean) => {
      if (isDesktop) {
        setDesktopOpen(open);
        writeDesktopOpen(open);
      } else {
        setDrawerOpen(open);
      }
    },
    [isDesktop],
  );

  const value = useMemo(
    () => ({ isDesktop, isOpen: isDesktop ? desktopOpen : drawerOpen, setOpen }),
    [isDesktop, desktopOpen, drawerOpen, setOpen],
  );

  return <SidebarContext.Provider value={value}>{children}</SidebarContext.Provider>;
}

export function useSidebar(): SidebarState {
  return useContext(SidebarContext);
}

function PanelIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 16 16" className="size-4" fill="none">
      <rect x="1.5" y="2.5" width="13" height="11" rx="2" stroke="currentColor" />
      <path d="M6 3v10" stroke="currentColor" />
    </svg>
  );
}

const TOGGLE_CLASSES =
  "flex size-8 shrink-0 items-center justify-center rounded-md text-ink-soft hover:bg-bg-bubble hover:text-ink max-lg:size-10";

/** Shown in page headers when the sidebar is closed. */
export function OpenSidebarButton() {
  const { isOpen, setOpen } = useSidebar();
  if (isOpen) return null;

  return (
    <button
      type="button"
      aria-label="Open sidebar"
      title="Open sidebar"
      className={`${TOGGLE_CLASSES} animate-fade-in`}
      onClick={() => setOpen(true)}
    >
      <PanelIcon />
    </button>
  );
}

/** Shown inside the sidebar. */
export function CloseSidebarButton() {
  const { setOpen } = useSidebar();

  return (
    <button
      type="button"
      aria-label="Close sidebar"
      title="Close sidebar"
      className={TOGGLE_CLASSES}
      onClick={() => setOpen(false)}
    >
      <PanelIcon />
    </button>
  );
}
