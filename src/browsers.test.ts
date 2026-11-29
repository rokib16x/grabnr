import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { BROWSERS, browserById, EXTENSION_GUIDE_URL } from "./browsers";

type Scope = { url: string; app?: string };
type Permission = string | { identifier: string; allow?: Scope[] };

const capability = JSON.parse(readFileSync("src-tauri/capabilities/default.json", "utf8")) as { permissions: Permission[] };
const openScopes = capability.permissions.flatMap((p) => (typeof p === "object" && p.identifier === "opener:allow-open-url" ? (p.allow ?? []) : []));

describe("extension install links", () => {
  it("lets the app open every browser's extensions page in that browser", () => {
    for (const b of BROWSERS) expect(openScopes, b.name).toContainEqual({ url: b.extensionsPage, app: b.macApp });
  });

  it("downloads the release package for the right browser family", () => {
    for (const id of ["chrome", "brave", "edge"] as const) expect(browserById(id).packageUrl).toMatch(/\/releases\/latest\/download\/grabnr-chrome\.zip$/);
    expect(browserById("firefox").packageUrl).toMatch(/\/releases\/latest\/download\/grabnr-firefox\.zip$/);
  });

  it("only sends plain links to the default browser over https", () => {
    for (const url of [...BROWSERS.map((b) => b.packageUrl), EXTENSION_GUIDE_URL]) expect(url.startsWith("https://")).toBe(true);
  });

  it("rejects an unknown browser", () => {
    expect(() => browserById("safari" as never)).toThrow("Unknown browser");
  });
});
