// Where to send the user to install the browser extension: the release download and each browser's extensions page.

const RELEASES = "https://github.com/rokib16x/grabnr/releases/latest/download";

export const EXTENSION_GUIDE_URL = "https://github.com/rokib16x/grabnr/blob/main/extension/README.md";

export type BrowserId = "chrome" | "brave" | "edge" | "firefox";

export type BrowserTarget = {
  id: BrowserId;
  name: string;
  /** The page where the extension is loaded (needs developer mode for an unpacked install). */
  extensionsPage: string;
  /** The release file this browser installs. */
  packageUrl: string;
  /** The macOS app that can open `extensionsPage` (browsers refuse their own internal pages from a plain link). */
  macApp: string;
};

const chromiumPackage = `${RELEASES}/grabnr-chrome.zip`;

export const BROWSERS: readonly BrowserTarget[] = [
  { id: "chrome", name: "Chrome", extensionsPage: "chrome://extensions", packageUrl: chromiumPackage, macApp: "Google Chrome" },
  { id: "brave", name: "Brave", extensionsPage: "brave://extensions", packageUrl: chromiumPackage, macApp: "Brave Browser" },
  { id: "edge", name: "Edge", extensionsPage: "edge://extensions", packageUrl: chromiumPackage, macApp: "Microsoft Edge" },
  { id: "firefox", name: "Firefox", extensionsPage: "about:debugging#/runtime/this-firefox", packageUrl: `${RELEASES}/grabnr-firefox.zip`, macApp: "Firefox" },
];

export function browserById(id: BrowserId): BrowserTarget {
  const b = BROWSERS.find((x) => x.id === id);
  if (!b) throw new Error(`Unknown browser: ${id}`);
  return b;
}
