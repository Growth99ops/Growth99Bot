import { useEffect, useMemo, useState } from "react";
import { api } from "@/state/api";

export function MemberPicker({ selected, change }: { selected: string[]; change(entries: string[]): void }) {
  const [query, setQuery] = useState("");
  const [members, setMembers] = useState<string[]>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let live = true;
    void api<{ directory?: string[] }>("/api/growth99/organizations?directory=1").then(data => {
      if (live) {
        setMembers(data.directory ?? []);
        setFailed(!data.directory);
      }
    }, () => { if (live) setFailed(true); });
    return () => { live = false; };
  }, []);
  const options = useMemo(() => [...new Set([...(members ?? []), ...selected])].sort(), [members, selected]);
  const chosen = new Set(selected);
  const matches = options.filter(entry => entry.toLowerCase().includes(query.trim().toLowerCase()));
  const [limit, setLimit] = useState(50);
  return <div className="g99-member-picker">
    <label>Members and domain rules ({chosen.size} selected)
      <input type="search" placeholder="Find an existing member" value={query}
        onChange={event => { setQuery(event.target.value); setLimit(50); }} />
    </label>
    {failed ? <p role="alert">Could not load the directory. You can still enter addresses below.</p>
      : !members ? <p role="status">Loading directory…</p> : !matches.length && <p>No matching members.</p>}
    <div role="group" aria-label="Organization access">
      {matches.slice(0, limit).map(entry => <label key={entry} className="g99-org-all">
        <input type="checkbox" checked={chosen.has(entry)} onChange={event =>
          change(event.target.checked ? [...selected, entry] : selected.filter(value => value !== entry))} />
        <span>{entry.startsWith("@") ? "Everyone at " + entry.slice(1) : entry}</span>
      </label>)}
      {matches.length > limit && <button type="button" onClick={() => setLimit(limit + 50)}>Show more</button>}
    </div>
    <p>Domain rules grant access to everyone in that domain, even if their individual box is unchecked.</p>
  </div>;
}
