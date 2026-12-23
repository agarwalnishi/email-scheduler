"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ChevronDown, LogOut, MessageSquare } from "lucide-react";
import { api, slackConnectUrl } from "@/lib/api";
import type { SlackStatus, User } from "@/types/api";

export function UserMenu({ user }: { user: User }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [slack, setSlack] = useState<SlackStatus | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    api<SlackStatus>("/api/slack/status").then(setSlack).catch(() => setSlack(null));

    function closeOnOutsideClick(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", closeOnOutsideClick);
    return () => document.removeEventListener("mousedown", closeOnOutsideClick);
  }, [open]);

  async function logout() {
    await api("/api/auth/logout", { method: "POST" }).catch(() => null);
    router.replace("/login");
  }

  async function disconnectSlack() {
    await api("/api/slack", { method: "DELETE" });
    setSlack({ connected: false, channel: null, teamName: null });
  }

  return (
    <div ref={menuRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="flex w-full items-center gap-3 rounded-xl bg-gray-50 px-3 py-2 text-left transition hover:bg-gray-100"
      >
        <Avatar user={user} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm text-gray-900">{user.name}</span>
          <span className="block truncate text-xs text-gray-500">{user.email}</span>
        </span>
        <ChevronDown size={16} className="text-gray-400" />
      </button>

      {open && (
        <div className="absolute left-0 right-0 z-20 mt-1 rounded-xl border border-gray-200 bg-white py-1 text-sm shadow-lg">
          {slack?.connected ? (
            <div className="px-3 py-2">
              <p className="text-gray-700">Slack: {slack.channel}</p>
              <button onClick={disconnectSlack} className="mt-1 text-xs text-red-600 hover:underline">
                Disconnect
              </button>
            </div>
          ) : (
            <a
              href={slackConnectUrl}
              className="flex items-center gap-2 px-3 py-2 text-gray-700 hover:bg-gray-50"
            >
              <MessageSquare size={14} /> Connect Slack
            </a>
          )}
          <button
            onClick={logout}
            className="flex w-full items-center gap-2 px-3 py-2 text-gray-700 hover:bg-gray-50"
          >
            <LogOut size={14} /> Logout
          </button>
        </div>
      )}
    </div>
  );
}

function Avatar({ user }: { user: User }) {
  if (!user.avatarUrl) {
    return (
      <span className="flex h-8 w-8 items-center justify-center rounded-full bg-green-100 text-sm font-medium text-green-700">
        {user.name.charAt(0).toUpperCase()}
      </span>
    );
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={user.avatarUrl}
      alt=""
      referrerPolicy="no-referrer"
      className="h-8 w-8 rounded-full object-cover"
    />
  );
}