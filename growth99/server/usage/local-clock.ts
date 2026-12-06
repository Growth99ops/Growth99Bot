// Growth99 customization: upstream's insights turn every ledger row's time into the viewer's local day and hour with
// `Intl.DateTimeFormat#formatToParts`, about half of a Usage request's time. Every row in the same quarter hour gets
// the same answer, so it is asked once per quarter hour.

const SLOT_MS = 15 * 60_000;

interface LocalTime { day: string; weekday: number; hour: number }

const same = (a: LocalTime, b: LocalTime) => a.day === b.day && a.hour === b.hour && a.weekday === b.weekday;

/** `clock` answered once per quarter hour. A quarter hour whose first and last moment differ (a zone offset that is not
 * a multiple of 15 minutes, as old local mean times are) is asked for each time instead, so the answer is always
 * `clock`'s own. */
export function memoClock<T extends LocalTime>(clock: (at: number) => T): (at: number) => T {
  const slots = new Map<number, T | null>();
  return (at) => {
    const slot = Math.floor(at / SLOT_MS);
    let held = slots.get(slot);
    if (held === undefined) {
      const first = clock(slot * SLOT_MS);
      held = same(first, clock(slot * SLOT_MS + SLOT_MS - 1)) ? first : null;
      slots.set(slot, held);
    }
    return held ?? clock(at);
  };
}
