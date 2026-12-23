import { Clock } from "lucide-react";
import type { EmailListItem } from "@/types/api";
import { formatShortDateTime } from "@/lib/format";

export function StatusPill({ email }: { email: EmailListItem }) {
  if (email.status === "SENT") {
    return (
      <span className="shrink-0 rounded-md bg-gray-100 px-2 py-0.5 text-xs text-gray-600">
        Sent
      </span>
    );
  }

  if (email.status === "FAILED") {
    return (
      <span className="shrink-0 rounded-md bg-red-50 px-2 py-0.5 text-xs text-red-600">
        Failed
      </span>
    );
  }

  return (
    <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-orange-300 bg-orange-50 px-2 py-0.5 text-xs text-orange-600">
      <Clock size={12} />
      {email.status === "SENDING" ? "Sending..." : formatShortDateTime(email.scheduledAt)}
    </span>
  );
}