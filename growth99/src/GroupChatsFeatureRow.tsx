// Growth99 customization: Settings → Features → Department group chats. The same switch as in Department access, where
// one department's group chat can also be turned off on its own. Admins only: the server refuses anyone else.
import { useState } from "react";

import { SettingRow, Switch } from "@/components/SettingsPrimitives";
import { api } from "@/state/api";
import { useOwnerOrAdmin } from "@/lib/use-owner-or-admin";
import { setHiddenGroupChats, useHiddenGroupChats, type HiddenGroupChats } from "./sidebar/hidden-group-chats";

export function GroupChatsFeatureRow() {
  const hidden = useHiddenGroupChats();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const admin = useOwnerOrAdmin();
  if (admin === false) return null;
  const on = !hidden.all;
  const save = async () => {
    setSaving(true);
    setError("");
    try {
      const next = await api<{ hiddenGroupChats: HiddenGroupChats }>("/api/growth99/department-access/group-chats", { method: "PUT", body: JSON.stringify({ all: on }) });
      setHiddenGroupChats(next.hiddenGroupChats);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setSaving(false);
    }
  };
  const some = !hidden.all && hidden.departments.length > 0;
  return (
    <SettingRow title="Department group chats"
      subtitle={some ? `On, except ${hidden.departments.join(", ")}. Turn one department's off in People → Department access.` : "The group chat each department, and Everyone, gets in the sidebar. Turning it off hides it; messages are kept."}
      message={error ? <p role="alert" className="text-danger">{error}</p> : null}>
      <Switch data-growth99="group-chats-switch" checked={on} aria-label="Department group chats" disabled={saving} onClick={() => void save()}
        className="disabled:cursor-wait disabled:opacity-50" />
    </SettingRow>
  );
}
