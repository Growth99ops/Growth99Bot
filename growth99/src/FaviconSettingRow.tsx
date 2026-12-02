// Growth99 customization: Settings → Appearance → Look → Tab icon. Plain English on purpose (growth99/README.md).
import { useEffect, useRef, useState } from "react";
import { Loader2 } from "lucide-react";

import { api } from "@/state/api";
import { SettingRow } from "@/components/SettingsPrimitives";
import { applyCustomFavicon, BRANDING_PATH } from "./custom-title";

const ICON_PX = 64;
const MAX_SVG_CHARS = 150_000;
const ACCEPT = "image/png,image/svg+xml,image/x-icon,image/vnd.microsoft.icon,image/webp,image/gif,image/jpeg";

function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("could not read that file"));
    reader.readAsDataURL(file);
  });
}

/** Pictures become a 64px square PNG, so any photo fits the server's size limit and stays sharp on high-density tabs.
 * SVG and ICO keep their own file: they already scale, or already carry tab sizes. */
async function iconFrom(file: File): Promise<string> {
  const dataUrl = await readAsDataUrl(file);
  if (file.type === "image/svg+xml" || file.type.includes("icon")) {
    if (dataUrl.length > MAX_SVG_CHARS) throw new Error("that icon is too large; use one under 100 KB");
    return dataUrl;
  }
  const image = new Image();
  image.src = dataUrl;
  await image.decode();
  const canvas = document.createElement("canvas");
  canvas.width = ICON_PX;
  canvas.height = ICON_PX;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("this browser cannot resize pictures");
  const side = Math.min(image.naturalWidth, image.naturalHeight);
  context.drawImage(image, (image.naturalWidth - side) / 2, (image.naturalHeight - side) / 2, side, side, 0, 0, ICON_PX, ICON_PX);
  return canvas.toDataURL("image/png");
}

export function FaviconSettingRow() {
  const [saved, setSaved] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    void api<{ favicon?: string | null }>(BRANDING_PATH).then((body) => setSaved(body.favicon ?? null))
      .catch((cause: unknown) => setError(cause instanceof Error ? cause.message : String(cause)));
  }, []);

  const save = async (favicon: string | null) => {
    setBusy(true);
    setError(null);
    setDone(false);
    try {
      const body = await api<{ favicon: string | null }>(BRANDING_PATH, { method: "PUT", body: JSON.stringify({ favicon }) });
      setSaved(body.favicon);
      applyCustomFavicon(body.favicon);
      setDone(true);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setBusy(false);
    }
  };

  const choose = async (file: File | undefined) => {
    if (!file) return;
    try {
      await save(await iconFrom(file));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    }
  };

  return (
    <SettingRow
      title="Tab icon"
      subtitle="The small picture on the browser tab, for everyone on this server. A square PNG or SVG looks best."
      message={error ? <span role="alert" className="text-danger">{error}</span> : done ? "Saved. Others see it the next time they open the app." : undefined}
    >
      <div data-growth99="favicon" className="flex items-center gap-2">
        <img src={saved ?? "/app-icon.svg"} alt="" width={24} height={24} className="h-6 w-6 rounded-[6px] object-contain" />
        <input ref={input} type="file" accept={ACCEPT} className="hidden" aria-label="Tab icon file"
          onChange={(event) => { void choose(event.target.files?.[0]); event.target.value = ""; }} />
        <button type="button" disabled={busy} className="ui-button" onClick={() => input.current?.click()}>
          {busy ? <Loader2 size={13} className="animate-spin" /> : null}{saved ? "Change" : "Upload"}
        </button>
        {saved && <button type="button" disabled={busy} className="settings-quiet cursor-pointer" onClick={() => void save(null)}>Reset</button>}
      </div>
    </SettingRow>
  );
}
