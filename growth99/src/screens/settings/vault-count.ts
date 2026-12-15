import { useEffect, useState } from "react";

const updates = new EventTarget();

export function usePublishVaultCount(count: number | null) {
  useEffect(() => {
    if (count !== null) updates.dispatchEvent(new CustomEvent("count", { detail: count }));
  }, [count]);
}

export function useVaultCount() {
  const [count, setCount] = useState<number | null>(null);
  useEffect(() => {
    const receive = (event: Event) => setCount((event as CustomEvent<number>).detail);
    updates.addEventListener("count", receive);
    return () => updates.removeEventListener("count", receive);
  }, []);
  return count;
}
