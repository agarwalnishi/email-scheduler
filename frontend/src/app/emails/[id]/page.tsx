"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, ExternalLink, Star } from "lucide-react";
import { api, ApiError } from "@/lib/api";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import { Spinner } from "@/components/ui/Spinner";
import { StatusPill } from "@/components/StatusPill";
import { formatFullDateTime } from "@/lib/format";
import type { EmailDetail } from "@/types/api";

function EmailView() {
  const { id } = useParams<{ id: string }>();
  const { user, error: userError } = useCurrentUser();
  const [email, setEmail] = useState<EmailDetail | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    api<EmailDetail>(`/api/emails/${id}`)
      .then(setEmail)
      .catch((err) => {
        setError(
          err instanceof ApiError && err.status === 404
            ? "This email doesn't exist, or it isn't yours."
            : "Could not load this email.",
        );
      });
  }, [user, id]);

  async function toggleStar() {
    if (!email) return;
    const starred = !email.starred;
    setEmail({ ...email, starred });

    try {
      await api(`/api/emails/${email.id}/star`, {
        method: "PATCH",
        body: JSON.stringify({ starred }),
      });
    } catch {
      setEmail((current) => (current ? { ...current, starred: !starred } : current));
      setError("Could not update the star.");
    }
  }

  if (userError) return <p className="p-8 text-sm text-red-600">{userError}</p>;
  if (!user || (!email && !error)) return <Spinner />;

  return (
    <div className="min-h-screen px-6 py-5">
      <header className="flex items-center gap-3">
        <Link href="/dashboard" aria-label="Back to dashboard" className="text-gray-700 hover:text-gray-900">
          <ArrowLeft size={20} />
        </Link>
        <h1 className="min-w-0 flex-1 truncate text-xl text-gray-900">
          {email?.subject ?? "Email"}
        </h1>
        {email && (
          <button
            type="button"
            onClick={toggleStar}
            aria-label={email.starred ? "Unstar email" : "Star email"}
            className="text-gray-300 transition hover:text-yellow-500"
          >
            <Star size={18} className={email.starred ? "fill-yellow-400 text-yellow-400" : ""} />
          </button>
        )}
      </header>

      {error && (
        <p className="mx-auto mt-6 max-w-3xl rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </p>
      )}

      {email && (
        <article className="mx-auto mt-8 max-w-3xl">
          <div className="flex items-start gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-green-600 text-sm font-medium text-white">
              {email.from.charAt(0).toUpperCase()}
            </span>

            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-gray-900">{email.from}</p>
              <p className="truncate text-xs text-gray-500">to {email.recipient}</p>
            </div>

            <div className="flex shrink-0 flex-col items-end gap-1 text-xs text-gray-500">
              <StatusPill email={email} />
              <span>{formatFullDateTime(email.sentAt ?? email.scheduledAt)}</span>
            </div>
          </div>

          {email.error && (
            <p className="mt-4 rounded-lg bg-red-50 px-4 py-2 text-xs text-red-700">
              Last error: {email.error}
            </p>
          )}

          <div
            className="tiptap mt-6 text-sm text-gray-800"
            dangerouslySetInnerHTML={{ __html: email.body }}
          />

          {email.previewUrl && (
            <a
              href={email.previewUrl}
              target="_blank"
              rel="noreferrer"
              className="mt-8 inline-flex items-center gap-1 text-xs font-medium text-green-700 hover:underline"
            >
              View the delivered email on Ethereal <ExternalLink size={12} />
            </a>
          )}
        </article>
      )}
    </div>
  );
}

export default function EmailPage() {
  return (
    <Suspense fallback={<Spinner />}>
      <EmailView />
    </Suspense>
  );
}