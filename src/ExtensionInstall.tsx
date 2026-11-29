import { useState } from "react";
import { api } from "./api";
import { BROWSERS, EXTENSION_GUIDE_URL, type BrowserTarget } from "./browsers";
import { t } from "./i18n";
import { isMac } from "./platform";

/** Settings card that sends the user to the extension download and to each browser's extensions page. */
export function ExtensionInstall() {
  const [error, setError] = useState<string | null>(null);

  const run = async (action: () => Promise<void>, fallback?: { browser: string; url: string }) => {
    setError(null);
    try {
      await action();
    } catch {
      if (!fallback) {
        setError(t("Could not open the link."));
        return;
      }
      await navigator.clipboard.writeText(fallback.url).catch(() => {});
      setError(t("Could not open {browser}. The address {url} is copied; paste it into the browser's address bar.", fallback));
    }
  };

  const openPage = (b: BrowserTarget) => run(() => api.openUrl(b.extensionsPage, b.macApp), { browser: b.name, url: b.extensionsPage });
  const copyPage = (b: BrowserTarget) => run(() => navigator.clipboard.writeText(b.extensionsPage));

  return (
    <section className="card">
      <h3>{t("Install the extension")}</h3>
      <p className="hint">
        {t("Download the extension, unzip it, then open your browser's extensions page, turn on Developer mode, choose Load unpacked and pick the unzipped folder. In Firefox, choose Load Temporary Add-on and pick manifest.json.")}
      </p>
      {BROWSERS.map((b) => (
        <div className="srow" key={b.id}>
          <div className="srow-text"><b>{b.name}</b><small><code>{b.extensionsPage}</code></small></div>
          <div className="srow-ctl btn-row">
            <button onClick={() => run(() => api.openUrl(b.packageUrl))}>{t("Download")}</button>
            {isMac ? (
              <button className="ghost" onClick={() => openPage(b)}>{t("Open extensions page")}</button>
            ) : (
              <button className="ghost" onClick={() => copyPage(b)}>{t("Copy page address")}</button>
            )}
          </div>
        </div>
      ))}
      <div className="btn-row">
        <button className="ghost" onClick={() => run(() => api.openUrl(EXTENSION_GUIDE_URL))}>{t("Read the install guide")}</button>
      </div>
      {error && <p className="err">{error}</p>}
    </section>
  );
}
