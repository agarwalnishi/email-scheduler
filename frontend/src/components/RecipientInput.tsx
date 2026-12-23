"use client";

import { useRef, useState, type ChangeEvent, type KeyboardEvent } from "react";
import { Upload, X } from "lucide-react";
import { extractEmails, isValidEmail } from "@/lib/emails";

const VISIBLE_CHIPS = 3;

type Props = {
  value: string[];
  onChange: (emails: string[]) => void;
};

export function RecipientInput({ value, onChange }: Props) {
  const [draft, setDraft] = useState("");
  const [note, setNote] = useState<string | null>(null);
  const [expanded, setExpanded] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  function addEmails(emails: string[]) {
    const merged = [...new Set([...value, ...emails])];
    onChange(merged);
    return merged.length - value.length;
  }

  function commitDraft() {
    const email = draft.trim().replace(/,$/, "").toLowerCase();
    if (!email) return;

    if (!isValidEmail(email)) {
      setNote(`"${email}" is not a valid email address`);
      return;
    }

    addEmails([email]);
    setDraft("");
    setNote(null);
  }

  function handleKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Enter" || e.key === ",") {
      e.preventDefault();
      commitDraft();
    } else if (e.key === "Backspace" && draft === "" && value.length > 0) {
      onChange(value.slice(0, -1));
    }
  }

  async function handleFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    const found = extractEmails(await file.text());
    const added = addEmails(found);

    setNote(
      found.length > 0
        ? `${found.length} email addresses detected in ${file.name} (${added} new)`
        : `No email addresses found in ${file.name}`,
    );
  }

  function remove(email: string) {
    onChange(value.filter((v) => v !== email));
  }

  const shown = expanded ? value : value.slice(0, VISIBLE_CHIPS);
  const hiddenCount = value.length - shown.length;

  return (
    <div>
      <div className="flex items-center gap-2 border-b border-gray-200 py-2">
        <div className="flex flex-1 flex-wrap items-center gap-1.5">
          {shown.map((email) => (
            <span
              key={email}
              className="inline-flex items-center gap-1 rounded-full border border-green-600 px-2 py-0.5 text-xs text-gray-800"
            >
              {email}
              <button
                type="button"
                onClick={() => remove(email)}
                aria-label={`Remove ${email}`}
                className="text-gray-400 hover:text-gray-700"
              >
                <X size={12} />
              </button>
            </span>
          ))}

          {hiddenCount > 0 && (
            <button
              type="button"
              onClick={() => setExpanded(true)}
              className="rounded-full border border-green-600 px-2 py-0.5 text-xs text-green-700"
            >
              +{hiddenCount}
            </button>
          )}

          <input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={handleKeyDown}
            onBlur={commitDraft}
            placeholder={value.length === 0 ? "recipient@example.com" : ""}
            className="min-w-40 flex-1 text-sm outline-none placeholder:text-gray-400"
          />
        </div>

        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-green-700 hover:underline"
        >
          <Upload size={14} /> Upload List
        </button>
        <input
          ref={fileInputRef}
          type="file"
          accept=".csv,.txt,text/csv,text/plain"
          onChange={handleFile}
          className="hidden"
        />
      </div>

      {note && <p className="mt-1 text-xs text-gray-500">{note}</p>}
      {value.length > 0 && (
        <p className="mt-1 text-xs text-gray-500">
          {value.length} recipient{value.length === 1 ? "" : "s"}
        </p>
      )}
    </div>
  );
}