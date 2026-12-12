import { Check } from 'lucide-react';
import { Button } from '../ui';

const DAYS = [
  { key: 'mon', label: 'Mon', full: 'Monday' },
  { key: 'tue', label: 'Tue', full: 'Tuesday' },
  { key: 'wed', label: 'Wed', full: 'Wednesday' },
  { key: 'thu', label: 'Thu', full: 'Thursday' },
  { key: 'fri', label: 'Fri', full: 'Friday' },
  { key: 'sat', label: 'Sat', full: 'Saturday' },
  { key: 'sun', label: 'Sun', full: 'Sunday' },
];

const SLOTS = [
  { key: 'morning', label: 'Morning', hint: '08:00 – 12:00' },
  { key: 'afternoon', label: 'Afternoon', hint: '12:00 – 17:00' },
  { key: 'evening', label: 'Evening', hint: '17:00 – 21:00' },
  { key: 'night', label: 'Night', hint: '21:00 – 00:00' },
];

export function AvailabilityGrid({
  value = [],
  onChange,
  disabled = false,
  readOnly = false,
}) {
  const selectedSet = new Set(value.map((item) => `${item.day}:${item.slot}`));

  const toggleSlot = (day, slot) => {
    if (disabled || readOnly) return;
    const key = `${day}:${slot}`;
    if (selectedSet.has(key)) {
      onChange?.(value.filter((item) => !(item.day === day && item.slot === slot)));
    } else {
      onChange?.([...value, { day, slot }]);
    }
  };

  return (
    <div className="flex flex-col gap-3 w-full">
      {!readOnly && (
        <div className="flex items-center justify-between gap-3">
          <p className="text-xs text-muted">
            Select the times you are typically open for peer study or mentoring ({value.length}/28 selected).
          </p>
          {value.length > 0 && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={disabled}
              onClick={() => onChange?.([])}
            >
              Clear all
            </Button>
          )}
        </div>
      )}

      <div className="overflow-x-auto rounded-lg border border-border bg-surface-raised">
        <table className="w-full min-w-[540px] border-collapse text-left">
          <thead>
            <tr className="border-b border-border-subtle">
              <th className="py-3 px-4 text-xs font-medium text-muted w-36">
                Time window
              </th>
              {DAYS.map((day) => (
                <th
                  key={day.key}
                  scope="col"
                  className="py-3 px-2 text-center text-xs font-semibold text-foreground"
                >
                  {day.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-border-subtle">
            {SLOTS.map((slot) => (
              <tr key={slot.key}>
                <th scope="row" className="py-2.5 px-4 font-normal">
                  <div className="flex flex-col">
                    <span className="text-sm font-medium text-foreground">
                      {slot.label}
                    </span>
                    <span className="text-xs text-muted font-mono">
                      {slot.hint}
                    </span>
                  </div>
                </th>
                {DAYS.map((day) => {
                  const active = selectedSet.has(`${day.key}:${slot.key}`);
                  return (
                    <td key={day.key} className="p-1.5 text-center">
                      {readOnly ? (
                        <div
                          aria-label={`${day.full} ${slot.label}: ${active ? 'Available' : 'Unavailable'}`}
                          className={`mx-auto h-9 w-full max-w-[60px] rounded-md border flex items-center justify-center ${
                            active
                              ? 'bg-accent-subtle border-accent/40 text-accent-text'
                              : 'bg-surface border-border-subtle text-muted/40'
                          }`}
                        >
                          {active ? (
                            <Check className="h-4 w-4" aria-hidden="true" />
                          ) : (
                            <span aria-hidden="true">—</span>
                          )}
                        </div>
                      ) : (
                        <button
                          type="button"
                          disabled={disabled}
                          aria-pressed={active}
                          aria-label={`${day.full} ${slot.label}`}
                          onClick={() => toggleSlot(day.key, slot.key)}
                          className={`mx-auto h-10 w-full max-w-[60px] rounded-md border flex items-center justify-center transition-colors duration-150 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                            active
                              ? 'bg-accent border-accent text-accent-foreground'
                              : 'bg-surface border-border text-muted hover:border-muted hover:text-foreground'
                          }`}
                        >
                          {active ? (
                            <Check className="h-4 w-4" aria-hidden="true" />
                          ) : (
                            <span className="sr-only">Unavailable</span>
                          )}
                        </button>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
