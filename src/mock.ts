// Browser-only stand-in for the Tauri backend, so the UI can be developed and checked without the native shell.
import type { AppState, EngineEvent, Item, LinksResponse, Settings } from "./types";

type Handlers = { item: (i: Item) => void; removed: (id: string) => void; event: (id: string, e: EngineEvent) => void };

let handlers: Handlers | null = null;
const items: Item[] = [];
const settings: Settings = { dest_dir: "/Users/you/Downloads", enabled_links: null, conns_per_route: 8, max_active: 3, speed_limit_kbps: 0, auto_retry: 3, link_rules: {}, skip_cellular: false, proxy: "", onboarded: false, sound: true, schedule: [], after_command: "", webhook_url: "", quarantine: true, keychain: false, hls_to_mp4: true, prevent_sleep: true, ssh_key: "", token: "d3adbeefcafe0123456789abcdef0123456789abcd" };
const timers = new Map<string, number>();
let autostart = false;

function seed(name: string, total: number, status: Item["status"], downloaded: number): Item {
  const it: Item = { id: Math.random().toString(16).slice(2, 10), url: `https://example.com/files/${name}`, filename: name, dir: settings.dest_dir, status, total, downloaded, path: status === "done" ? `${settings.dest_dir}/${name}` : null, error: null, added: Date.now() / 1000, checksum: null, priority: 0, retries: 0 };
  items.unshift(it);
  return it;
}

function run(it: Item) {
  const chunks = Math.ceil((it.total ?? 0) / (8 << 20));
  const done = new Set<number>();
  let next = 0;
  handlers?.event(it.id, { type: "started", filename: it.filename ?? "file", total: it.total, chunks, ranges: true, resumed_chunks: 0 });
  const speeds = [5.2e6, 8.1e6, 2.2e6];
  const wire = [0, 0, 0];
  const t = window.setInterval(() => {
    const jitter = () => 0.8 + Math.random() * 0.4;
    const rs = speeds.map((s, i) => {
      const bps = s * jitter();
      wire[i] += bps * 0.25;
      return { name: ["en0", "en5", "en7"][i], bytes: wire[i], bytes_per_sec: bps, connections: 8, down: false };
    });
    const total = rs.reduce((a, r) => a + r.bytes_per_sec, 0);
    it.downloaded = Math.min(it.total ?? 0, it.downloaded + total * 0.25);
    const should = Math.floor((it.downloaded / (it.total ?? 1)) * chunks);
    while (next < should) {
      const route = Math.floor(Math.random() * 3);
      done.add(next);
      handlers?.event(it.id, { type: "chunk_done", idx: next++, route });
    }
    handlers?.event(it.id, { type: "progress", downloaded: it.downloaded, total: it.total, bytes_per_sec: total, routes: rs });
    if (it.downloaded >= (it.total ?? 0)) {
      clearInterval(t);
      it.status = "done";
      it.path = `${it.dir}/${it.filename}`;
      handlers?.item({ ...it });
    }
  }, 250);
  timers.set(it.id, t);
  it.status = "downloading";
  handlers?.item({ ...it });
}

export const mock = {
  subscribe(h: Handlers) {
    handlers = h;
    setTimeout(() => items.filter((i) => i.status === "downloading").forEach(run), 50);
    return () => { handlers = null; };
  },
  async call(cmd: string, args: Record<string, unknown> = {}): Promise<unknown> {
    switch (cmd) {
      case "get_state": {
        if (!items.length) {
          seed("Lo-fi Mix.mp3", 120e6, "done", 120e6);
          seed("UI Inspiration Pack.zip", 850e6, "done", 850e6);
          seed("Project Files.zip", 2.1e9, "paused", 0.7e9);
          seed("Figma Setup.dmg", 520e6, "downloading", 160e6);
          seed("Beautiful Nature 4K.mp4", 2.4e9, "downloading", 1.2e9);
          const bad = seed("backup.zip", 400e6, "error", 0);
          bad.error = "HTTP 404 Not Found";
        }
        return { downloads: items, settings, api_port: 17653, api_ok: true, schedule: { hold: false, limit_kbps: 0, rule: null }, after_all: "none", keychain_available: true } satisfies AppState;
      }
      case "get_links":
        return {
          links: [
            { name: "en0", label: "Wi-Fi", kind: "wi_fi", ipv4: "10.0.0.14", gateway: "10.0.0.1", is_default_route: false, link_speed_mbps: 866 },
            { name: "en5", label: "Ethernet", kind: "ethernet", ipv4: "192.168.89.56", gateway: "192.168.88.1", is_default_route: true, link_speed_mbps: 1000 },
            { name: "en7", label: "iPhone Hotspot", kind: "cellular", ipv4: "172.20.10.2", gateway: "172.20.10.1", is_default_route: false, link_speed_mbps: null },
          ],
          shared_gateways: [],
          binding: "interface",
        } satisfies LinksResponse;
      case "add_download": {
        const dup = items.find((i) => i.url.endsWith("/" + String(args.url).split("/").pop()) && i.url === args.url);
        if (dup) return { id: dup.id, duplicate: true };
        const u = String(args.url);
        const named = /^magnet:/i.test(u) ? (new URLSearchParams(u.slice(u.indexOf("?") + 1)).get("dn") ?? "Torrent") : u.split("/").pop() || "download";
        const it = seed(named, 600e6, "queued", 0);
        handlers?.item({ ...it });
        setTimeout(() => run(it), 300);
        return { id: it.id, duplicate: false };
      }
      case "add_batch": {
        const urls = String(args.text).split(/\s+/).filter((u) => /^https?:\/\//.test(u));
        urls.forEach((u) => { const it = seed(u.split("/").pop() || "download", 300e6, "queued", 0); handlers?.item({ ...it }); setTimeout(() => run(it), 300); });
        return { added: urls.length, duplicates: 0, skipped: 0 };
      }
      case "list_hls_variants":
        return /master/.test(String(args.url))
          ? [
              { url: "https://v.example/1080/index.m3u8", bandwidth: 5000000, width: 1920, height: 1080, label: "1080p · 5.0 Mbps" },
              { url: "https://v.example/720/index.m3u8", bandwidth: 2800000, width: 1280, height: 720, label: "720p · 2.8 Mbps" },
              { url: "https://v.example/360/index.m3u8", bandwidth: 800000, width: 640, height: 360, label: "360p · 0.8 Mbps" },
            ]
          : [];
      case "grab_links": {
        const base = String(args.url).replace(/\/[^/]*$/, "");
        return ["release-1.0.zip", "release-1.1.zip", "manual.pdf", "demo.mp4", "notes.txt"].map((f) => ({ url: `${base}/${f}`, text: f }));
      }
      case "get_history": {
        const day = 86400;
        const now = Date.now() / 1000;
        return [
          { id: "h1", name: "Beautiful Nature 4K.mp4", url: "https://example.com/a.mp4", bytes: 2.4e9, finished: now - 3600, active_secs: 95, link_bytes: { en0: 8e8, en5: 1.1e9, en7: 5e8 }, saved_secs: 61 },
          { id: "h2", name: "Figma Setup.dmg", url: "https://example.com/f.dmg", bytes: 5.2e8, finished: now - day, active_secs: 22, link_bytes: { en0: 2e8, en5: 3e8 }, saved_secs: 14 },
          { id: "h3", name: "UI Inspiration Pack.zip", url: "https://example.com/u.zip", bytes: 8.5e8, finished: now - 3 * day, active_secs: 41, link_bytes: { en5: 9e8 }, saved_secs: 0 },
        ];
      }
      case "folder_available":
        // Browser preview: treat other drives as unplugged, so the warning can be seen and tested.
        return !String(args.path).startsWith("/Volumes/");
      case "clear_history": return;
      case "export_history": return;
      case "reorder_download": {
        const queue = [...items].reverse().sort((a, b) => b.priority - a.priority);
        const from = queue.findIndex((i) => i.id === args.id);
        if (from < 0) return;
        const [it] = queue.splice(from, 1);
        const at = args.before ? queue.findIndex((i) => i.id === args.before) : -1;
        queue.splice(at < 0 ? queue.length : at, 0, it);
        queue.forEach((q, i) => { q.priority = queue.length - i; handlers?.item({ ...q }); });
        return;
      }
      case "update_link": { const it = items.find((i) => i.id === args.id); if (it) { it.url = String(args.url); it.error = null; run(it); } return; }
      case "set_after_all": return;
      case "export_settings": case "export_queue": return;
      case "get_diagnostics": return "grabnr 0.1.0\nmacos aarch64\n\nConnections\n  en0  Wi-Fi  WiFi  enabled\n\nDownloads: 2 downloading, 0 queued, 1 paused, 3 finished, 1 failed\n";
      case "thumbnail": return null;
      case "move_download": { const it = items.find((i) => i.id === args.id); if (it) { it.priority += args.toFront ? 1 : -1; handlers?.item({ ...it }); } return; }
      case "pause_download": { const it = items.find((i) => i.id === args.id); if (it) { clearInterval(timers.get(it.id)); it.status = "paused"; handlers?.item({ ...it }); } return; }
      case "resume_download": { const it = items.find((i) => i.id === args.id); if (it) run(it); return; }
      case "remove_download": { const k = items.findIndex((i) => i.id === args.id); if (k >= 0) items.splice(k, 1); handlers?.removed(String(args.id)); return; }
      case "set_settings": Object.assign(settings, args.patch); return settings;
      case "get_autostart": return autostart;
      case "set_autostart": autostart = Boolean(args.enabled); return autostart;
      case "allow_pairing": return 60;
      case "pause_all": items.filter((i) => i.status === "downloading").forEach((i) => { clearInterval(timers.get(i.id)); i.status = "paused"; handlers?.item({ ...i }); }); return;
      case "resume_all": items.filter((i) => i.status === "paused").forEach(run); return;
      case "take_open_settings": return false;
      case "pending_adds": return [];
      case "discard_pending": return;
      case "check_update": throw "Updates are not available in this build.";
      case "install_update": return;
      case "quit_app": case "show_main_window": return;
      case "run_spike": throw "Link test is only available in the desktop app";
      default: return;
    }
  },
};
