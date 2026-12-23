"use client";

import { useState } from "react";
import { Button } from "./ui/Button";

const PRESETS = [
  { label: "Tomorrow, 9:00 AM", hour: 9 },
  { label: "Tomorrow, 10:00 AM", hour: 10 },
  { label: "Tomorrow, 11:00 AM", hour: 11 },
  { label: "Tomorrow, 3:00 PM", hour: 15 },
];

function tomorrowAt(hour: number) {
  const date = new Date();
  date.setDate(date.getDate() + 1);
  date.setHours(hour, 0, 0, 0);
  return date;
}

function toLocalInputValue(date: Date) {
  const offsetMs = date.getTimezoneOffset() * 60_000;
  return new Date(date.getTime() - offsetMs).toISOString().slice(0, 16);
}

type Props = {
  onConfirm: (date: Date) => void;
  onCancel: () => void;
};

export function SendLaterPopover({ onConfirm, onCancel }: Props) {
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | null>(null);

  function pick(newValue: string) {
    setValue(newValue);
    setError(null);
  }

  function done() {
    if (!value) {
      setError("Pick a date and time first.");
      return;
    }
    const date = new Date(value);
    if (date.getTime() <= Date.now()) {
      setError("Pick a time in the future.");
      return;
    }
    onConfirm(date);
  }

  return (
    <div className="absolute right-0 top-full z-20 mt-2 w-72 rounded-xl border border-gray-200 bg-white p-4 shadow-lg">
      <p className="text-sm font-medium text-gray-900">Send Later</p>

      <input
        type="datetime-local"
        value={value}
        min={toLocalInputValue(new Date())}
        onChange={(e) => pick(e.target.value)}
        className="mt-3 w-full border-b border-gray-200 pb-1 text-sm text-gray-700 outline-none"
      />

      <ul className="mt-3 space-y-1">
        {PRESETS.map((preset) => (
          <li key={preset.label}>
            <button
              type="button"
              onClick={() => pick(toLocalInputValue(tomorrowAt(preset.hour)))}
              className="w-full rounded px-1 py-1 text-left text-xs text-gray-600 hover:bg-gray-50"
            >
              {preset.label}
            </button>
          </li>
        ))}
      </ul>

      {error && <p className="mt-2 text-xs text-red-600">{error}</p>}

      <div className="mt-4 flex justify-end gap-2">
        <Button variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
        <Button variant="outline" onClick={done}>
          Done
        </Button>
      </div>
    </div>
  );
}