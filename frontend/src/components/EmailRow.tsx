"use client";

import Link from "next/link";
import { Star } from "lucide-react";
import type { EmailListItem } from "@/types/api";
import { StatusPill } from "./StatusPill";
import { formatShortDateTime } from "@/lib/format";

type Props = {
  email: EmailListItem;
  showSentTime: boolean;
  onToggleStar: (email: EmailListItem) => void;
};

export function EmailRow({ email, showSentTime, onToggleStar }: Props) {
  return (
    <li className="flex items-center gap-4 border-b border-gray-100 px-4 py-3 hover:bg-gray-50">
      <Link href={`/emails/${email.id}`} className="flex min-w-0 flex-1 items-center gap-6">
        <span className="w-44 shrink-0 truncate text-sm text-gray-900">To: {email.recipient}</span>

        <span className="flex min-w-0 flex-1 items-center gap-2 text-sm">
          <StatusPill email={email} />
          <span className="truncate">
            <span className="font-medium text-gray-900">{email.subject}</span>
            <span className="text-gray-400"> - {email.preview}</span>
          </span>
        </span>
      </Link>

      {showSentTime && email.sentAt && (
        <span className="shrink-0 text-xs text-gray-400">
          {formatShortDateTime(email.sentAt)}
        </span>
      )}

      <button
        type="button"
        onClick={() => onToggleStar(email)}
        aria-label={email.starred ? "Unstar email" : "Star email"}
        className="shrink-0 text-gray-300 transition hover:text-yellow-500"
      >
        <Star size={16} className={email.starred ? "fill-yellow-400 text-yellow-400" : ""} />
      </button>
    </li>
  );
}