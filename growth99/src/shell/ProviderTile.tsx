// Growth99 customization: a provider's own mark (upstream's ProviderIcons) on the design's neutral plate, 20px in rows
// and 34px in headers. The plate is neutral because upstream's DESIGN.md keeps provider marks out of tinted squares.
import { InstanceProviderMark, ProviderMark } from "@/components/ProviderIcons";
import type { InstanceInfo } from "@/state/store";

export function ProviderTile({ instance, driverKind, size = 20 }: {
  instance?: Pick<InstanceInfo, "driverKind" | "icon"> | null;
  driverKind?: string;
  size?: 20 | 34;
}) {
  const mark = size === 34 ? 20 : 12;
  return (
    <span className="g99-plate" data-size={size === 34 ? "34" : undefined} aria-hidden="true">
      {instance ? <InstanceProviderMark instance={instance} size={mark} subtle /> : <ProviderMark driverKind={driverKind ?? ""} size={mark} />}
    </span>
  );
}
