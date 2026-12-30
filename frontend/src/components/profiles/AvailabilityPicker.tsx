import { cn } from "@/lib/utils";
import {
  DAYS_OF_WEEK,
  TIME_SLOTS,
  type AvailabilitySlot,
  type TimeSlot,
} from "@/types/profile";

interface AvailabilityPickerProps {
  value: AvailabilitySlot[];
  onChange: (next: AvailabilitySlot[]) => void;
}

export function AvailabilityPicker({ value, onChange }: AvailabilityPickerProps) {
  const keySet = new Set(value.map((slot) => `${slot.day_of_week}-${slot.time_slot}`));

  const toggle = (day: number, slot: TimeSlot) => {
    const key = `${day}-${slot}`;
    if (keySet.has(key)) {
      onChange(value.filter((item) => !(item.day_of_week === day && item.time_slot === slot)));
    } else {
      onChange([...value, { day_of_week: day, time_slot: slot }]);
    }
  };

  return (
    <div className="overflow-x-auto rounded-xl border border-[var(--border)] bg-[var(--surface)]">
      <table className="w-full min-w-[460px] text-xs">
        <thead>
          <tr className="border-b border-[var(--border)] bg-[var(--surface-muted)]/60">
            <th className="px-3 py-2.5 text-left font-medium text-[var(--muted-fg)]">Slot</th>
            {DAYS_OF_WEEK.map((day) => (
              <th key={day.value} className="px-2 py-2.5 text-center font-medium text-[var(--fg)]">
                {day.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {TIME_SLOTS.map((slot) => (
            <tr key={slot.value} className="border-b border-[var(--border)] last:border-b-0">
              <td className="px-3 py-2.5">
                <p className="font-medium text-[var(--fg)]">{slot.label}</p>
                <p className="text-[10px] text-[var(--muted-fg)]">{slot.hint}</p>
              </td>
              {DAYS_OF_WEEK.map((day) => {
                const active = keySet.has(`${day.value}-${slot.value}`);
                return (
                  <td key={day.value} className="px-1.5 py-2 text-center">
                    <button
                      type="button"
                      onClick={() => toggle(day.value, slot.value)}
                      aria-label={`${day.label} ${slot.label}`}
                      aria-pressed={active}
                      className={cn(
                        "mx-auto flex h-8 w-full max-w-[52px] items-center justify-center rounded-lg border text-[11px] font-medium transition-all cursor-pointer",
                        active
                          ? "border-[var(--primary)] bg-[var(--primary)] text-white shadow-xs"
                          : "border-[var(--border)] bg-[var(--bg)] text-[var(--muted-fg)] hover:border-[var(--primary)]/50 hover:text-[var(--fg)]"
                      )}
                    >
                      {active ? "✓" : "—"}
                    </button>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
