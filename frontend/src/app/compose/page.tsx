"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Clock } from "lucide-react";
import { api } from "@/lib/api";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import { Button } from "@/components/ui/Button";
import { Spinner } from "@/components/ui/Spinner";
import { RecipientInput } from "@/components/RecipientInput";
import { RichTextEditor } from "@/components/RichTextEditor";
import { SendLaterPopover } from "@/components/SendLaterPopover";
import type { CreateCampaignInput, CreateCampaignResponse, Sender } from "@/types/api";

export default function ComposePage() {
  const router = useRouter();
  const { user, error: userError } = useCurrentUser();

  const [senders, setSenders] = useState<Sender[]>([]);
  const [senderId, setSenderId] = useState("");
  const [recipients, setRecipients] = useState<string[]>([]);
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState({ html: "", isEmpty: true });
  const [delaySeconds, setDelaySeconds] = useState("2");
  const [hourlyLimit, setHourlyLimit] = useState("100");
  const [showSendLater, setShowSendLater] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    api<Sender[]>("/api/senders")
      .then((list) => {
        setSenders(list);
        setSenderId((current) => current || list[0]?.id || "");
      })
      .catch(() => setError("Could not load your senders."));
  }, [user]);

  function validate(): string | null {
    if (!senderId) return "Choose a sender.";
    if (recipients.length === 0) return "Add at least one recipient.";
    if (!subject.trim()) return "Add a subject.";
    if (body.isEmpty) return "Write the email body.";

    const delay = Number(delaySeconds);
    if (!Number.isInteger(delay) || delay < 0) {
      return "Delay must be a whole number of seconds (0 or more).";
    }

    const limit = Number(hourlyLimit);
    if (!Number.isInteger(limit) || limit < 1) {
      return "Hourly limit must be a whole number, at least 1.";
    }

    return null;
  }

  async function schedule(sendAt: Date | null) {
    const problem = validate();
    if (problem) {
      setError(problem);
      return;
    }

    setSubmitting(true);
    setError(null);

    const payload: CreateCampaignInput = {
      senderId,
      subject: subject.trim(),
      body: body.html,
      recipients,
      delaySeconds: Number(delaySeconds),
      hourlyLimit: Number(hourlyLimit),
      ...(sendAt ? { startAt: sendAt.toISOString() } : {}),
    };

    try {
      await api<CreateCampaignResponse>("/api/campaigns", {
        method: "POST",
        body: JSON.stringify(payload),
      });
      router.push("/dashboard");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not schedule the emails.");
      setSubmitting(false);
    }
  }

  if (userError) return <p className="p-8 text-sm text-red-600">{userError}</p>;
  if (!user) return <Spinner />;

  return (
    <div className="min-h-screen px-6 py-5">
      <header className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Link href="/dashboard" aria-label="Back to dashboard" className="text-gray-700 hover:text-gray-900">
            <ArrowLeft size={20} />
          </Link>
          <h1 className="text-xl text-gray-900">Compose New Email</h1>
        </div>

        <div className="relative flex items-center gap-2">
          <Button
            variant="outline"
            disabled={submitting}
            onClick={() => setShowSendLater((open) => !open)}
          >
            <Clock size={14} /> Send Later
          </Button>
          <Button loading={submitting} onClick={() => schedule(null)}>
            Send
          </Button>

          {showSendLater && (
            <SendLaterPopover
              onCancel={() => setShowSendLater(false)}
              onConfirm={(date) => {
                setShowSendLater(false);
                void schedule(date);
              }}
            />
          )}
        </div>
      </header>

      <div className="mx-auto mt-8 max-w-3xl space-y-5">
        {error && (
          <p className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>
        )}

        <Field label="From">
          <select
            value={senderId}
            onChange={(e) => setSenderId(e.target.value)}
            className="rounded-md bg-gray-50 px-3 py-1.5 text-sm text-gray-800 outline-none"
          >
            {senders.map((sender) => (
              <option key={sender.id} value={sender.id}>
                {sender.email}
              </option>
            ))}
          </select>
        </Field>

        <Field label="To">
                    <RecipientInput
            value={recipients}
            onChange={(list) => {
              setRecipients(list);
              setError(null);
            }}
          />
        </Field>

        <Field label="Subject">
          <input
            value={subject}
            onChange={(e) => {
              setSubject(e.target.value);
              setError(null);
            }}
            placeholder="Subject"
            className="w-full border-b border-gray-200 py-2 text-sm outline-none placeholder:text-gray-400"
          />
        </Field>

        <div className="flex flex-wrap items-center gap-8 pl-24">
          <NumberField
            label="Delay between 2 emails"
            suffix="sec"
            value={delaySeconds}
            onChange={setDelaySeconds}
          />
          <NumberField
            label="Hourly limit"
            suffix="emails"
            value={hourlyLimit}
            onChange={setHourlyLimit}
          />
        </div>

        <RichTextEditor onChange={(html, isEmpty) => setBody({ html, isEmpty })} />
      </div>
    </div>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-center gap-4">
      <span className="w-20 shrink-0 text-xs text-gray-600">{label}</span>
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}

function NumberField({
  label,
  suffix,
  value,
  onChange,
}: {
  label: string;
  suffix: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <label className="flex items-center gap-2 text-xs text-gray-600">
      {label}
      <input
        type="number"
        min={0}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-20 rounded-md border border-gray-200 px-2 py-1 text-sm text-gray-800 outline-none focus:border-green-500"
      />
      <span className="text-gray-400">{suffix}</span>
    </label>
  );
}