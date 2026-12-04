import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { open, save } from "@tauri-apps/plugin-dialog";
import { openUrl as openWithSystem } from "@tauri-apps/plugin-opener";
import { mock } from "./mock";
import type { PendingAdd, AddOptions, AddResult, AfterAll, HlsVariant, ScheduleEffect, BatchResult, HistoryRec, PageLink, AppState, EngineEvent, Item, LinksResponse, Settings, SpikeReport } from "./types";

const native = "__TAURI_INTERNALS__" in window;
const call = <T,>(cmd: string, args?: Record<string, unknown>) => (native ? invoke<T>(cmd, args) : (mock.call(cmd, args) as Promise<T>));

export const api = {
  state: () => call<AppState>("get_state"),
  links: () => call<LinksResponse>("get_links"),
  add: (url: string, options?: AddOptions) => call<AddResult>("add_download", { url, options: options ?? null }),
  pauseAll: () => call<void>("pause_all"),
  resumeAll: () => call<void>("resume_all"),
  quit: () => call<void>("quit_app"),
  checkUpdate: () => call<string | null>("check_update"),
  installUpdate: () => call<void>("install_update"),
  pendingAdds: () => call<PendingAdd[]>("pending_adds"),
  discardPending: (id: string) => call<void>("discard_pending", { id }),
  takeOpenSettings: () => call<boolean>("take_open_settings"),
  showMain: (settings = false) => call<void>("show_main_window", { settings }),
  addBatch: (text: string, options?: AddOptions) => call<BatchResult>("add_batch", { text, options: options ?? null }),
  hlsVariants: (url: string) => call<HlsVariant[]>("list_hls_variants", { url }),
  grabLinks: (url: string) => call<PageLink[]>("grab_links", { url }),
  history: () => call<HistoryRec[]>("get_history"),
  clearHistory: () => call<void>("clear_history"),
  exportHistory: async () => {
    const path = native ? await save({ defaultPath: "grabnr-history.csv", filters: [{ name: "CSV", extensions: ["csv"] }] }) : "grabnr-history.csv";
    if (path) await call<void>("export_history", { path });
    return path;
  },
  updateLink: (id: string, url: string) => call<void>("update_link", { id, url }),
  reorder: (id: string, before: string | null) => call<void>("reorder_download", { id, before }),
  setAfterAll: (action: AfterAll) => call<void>("set_after_all", { action }),
  move: (id: string, toFront: boolean) => call<void>("move_download", { id, toFront }),
  pause: (id: string) => call<void>("pause_download", { id }),
  resume: (id: string) => call<void>("resume_download", { id }),
  remove: (id: string, deleteFiles: boolean) => call<void>("remove_download", { id, deleteFiles }),
  reveal: (id: string) => call<void>("reveal_download", { id }),
  open: (id: string) => call<void>("open_download", { id }),
  setSettings: (patch: Partial<Settings>) => call<Settings>("set_settings", { patch }),
  autostart: () => call<boolean>("get_autostart"),
  setAutostart: (enabled: boolean) => call<boolean>("set_autostart", { enabled }),
  allowPairing: () => call<number>("allow_pairing"),
  spike: (only: string[], secs: number) => call<SpikeReport>("run_spike", { only, secs }),
  exportSettings: async () => {
    const path = native ? await save({ defaultPath: "grabnr-settings.json", filters: [{ name: "JSON", extensions: ["json"] }] }) : "grabnr-settings.json";
    if (path) await call<void>("export_settings", { path });
    return path;
  },
  importSettings: async () => {
    const path = native ? ((await open({ filters: [{ name: "JSON", extensions: ["json"] }] })) as string | null) : null;
    return path ? await call<Settings>("import_settings", { path }) : null;
  },
  exportQueue: async () => {
    const path = native ? await save({ defaultPath: "grabnr-links.txt", filters: [{ name: "Text", extensions: ["txt"] }] }) : "grabnr-links.txt";
    if (path) await call<void>("export_queue", { path });
    return path;
  },
  diagnostics: () => call<string>("get_diagnostics"),
  thumbnail: (id: string) => call<string | null>("thumbnail", { id }),
  /** Opens a link in the default browser, or in `app` (needed for a browser's own pages such as chrome://extensions). */
  openUrl: async (url: string, app?: string) => {
    if (native) await openWithSystem(url, app);
    else window.open(url, "_blank", "noopener");
  },
  /** Starts in `from` when given, so the picker opens where the current folder is rather than wherever it was last. */
  pickFolder: async (from?: string) => (native ? ((await open({ directory: true, defaultPath: from || undefined })) as string | null) : ((window as { __mockPickFolder?: string }).__mockPickFolder ?? "/Users/you/Documents")),
  /** False for a folder downloads cannot go to right now, such as one on an external drive that is not connected. */
  folderAvailable: (path: string) => call<boolean>("folder_available", { path }),
};

type Handlers = {
  item: (i: Item) => void;
  removed: (id: string) => void;
  event: (id: string, e: EngineEvent) => void;
  schedule?: (e: ScheduleEffect) => void;
  afterAll?: (a: AfterAll) => void;
};

/** Called when the menu bar popover asks the main window to open Preferences. */
export function onOpenSettings(cb: () => void): () => void {
  if (!native) return () => {};
  const p = listen("open-settings", cb);
  return () => void p.then((un) => un());
}

/** Called when the browser extension hands over a download for confirmation. */
export function onPendingAdd(cb: () => void): () => void {
  if (!native) return () => {};
  const p = listen("pending-add", cb);
  return () => void p.then((un) => un());
}

/** Subscribe to backend events; returns an unsubscribe function. */
export function subscribe(h: Handlers): () => void {
  if (!native) return mock.subscribe(h);
  const subs = [
    listen<Item>("item-updated", (e) => h.item(e.payload)),
    listen<string>("item-removed", (e) => h.removed(e.payload)),
    listen<{ id: string; event: EngineEvent }>("download-event", (e) => h.event(e.payload.id, e.payload.event)),
    listen<ScheduleEffect>("schedule-changed", (e) => h.schedule?.(e.payload)),
    listen<AfterAll>("after-all-changed", (e) => h.afterAll?.(e.payload)),
  ];
  return () => subs.forEach((p) => p.then((un) => un()));
}
