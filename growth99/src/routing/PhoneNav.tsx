import { useNeedsYouTotal } from "../needs-you/use-needs-you";
import { PlaceIcon } from "../rail/icons";
import { goToPlace } from "./go";
import { PLACES, type Place } from "./routes";

/** The five places as a bar along the bottom of a phone's screen (the rail shows from 768px up). */
export function PhoneNav({ at }: { at: Place | null }) {
  const needsYou = useNeedsYouTotal();
  return (
    <nav aria-label="Main" data-growth99-phone-nav="" className="g99-phone-nav">
      {PLACES.map(({ place, label }) => (
        <button key={place} type="button" className="g99-phone-nav-item" aria-current={at === place ? "page" : undefined}
          aria-label={place === "home" && needsYou ? `${label}, ${needsYou} need${needsYou === 1 ? "s" : ""} you` : undefined} onClick={() => goToPlace(place)}>
          <PlaceIcon place={place} />
          <span>{label}</span>
          {place === "home" && needsYou > 0 && <span className="g99-phone-nav-badge" aria-hidden="true">{needsYou > 99 ? "99+" : needsYou}</span>}
        </button>
      ))}
    </nav>
  );
}
