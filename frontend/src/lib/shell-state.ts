import { useSyncExternalStore } from "react";

/** The sidebar's remembered layout: whether the secondary panel is open, and which category it is showing. */
const KEY = "solarlanka-sidebar-v2";
const CHANGED = "solarlanka-sidebar-changed";

export interface SidebarState {
  panelOpen: boolean;
  /** The category currently shown in the secondary panel; null until a category has been opened. */
  activeCategory: string | null;
}

const EMPTY: SidebarState = { panelOpen: true, activeCategory: null };

function read(): string {
  try {
    // eslint-disable-next-line no-restricted-properties -- a non-auth layout preference, wrapped so blocked storage only means the default layout
    return window.localStorage.getItem(KEY) ?? "";
  } catch {
    return "";
  }
}

function parse(raw: string): SidebarState {
  if (!raw) return EMPTY;
  try {
    const value = JSON.parse(raw) as Partial<SidebarState>;
    return {
      panelOpen: value.panelOpen !== false,
      activeCategory: typeof value.activeCategory === "string" ? value.activeCategory : null,
    };
  } catch {
    return EMPTY;
  }
}

function subscribe(onChange: () => void): () => void {
  window.addEventListener(CHANGED, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(CHANGED, onChange);
    window.removeEventListener("storage", onChange);
  };
}

export function saveSidebarState(next: SidebarState): void {
  try {
    // eslint-disable-next-line no-restricted-properties -- see read()
    window.localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // Storage blocked or full: the layout simply is not remembered.
  }
  window.dispatchEvent(new Event(CHANGED));
}

/** The remembered layout; the default (panel open, nothing chosen yet) on the server and while storage is empty. */
export function useSidebarState(): SidebarState {
  const raw = useSyncExternalStore(subscribe, read, () => "");
  return parse(raw);
}
