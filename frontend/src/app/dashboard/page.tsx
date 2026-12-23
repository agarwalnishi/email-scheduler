"use client";

import { useEffect, useState } from "react";
import { Inbox, RefreshCw, Send } from "lucide-react";
import { api } from "@/lib/api";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import { Sidebar } from "@/components/Sidebar";
import { SearchBar } from "@/components/SearchBar";
import { EmailRow } from "@/components/EmailRow";
import { Spinner } from "@/components/ui/Spinner";
import { EmptyState } from "@/components/ui/EmptyState";
import type { EmailCounts, EmailListItem, EmailListResponse, Tab } from "@/types/api";

const AUTO_REFRESH_MS = 10_000;

export default function DashboardPage() {
  const { user, error: userError } = useCurrentUser();

  const [tab, setTab] = useState<Tab>("scheduled");
  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [emails, setEmails] = useState<EmailListItem[]>([]);
  const [counts, setCounts] = useState<EmailCounts | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedQuery(query.trim()), 300);
    return () => clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    const timer = setInterval(() => setRefreshKey((k) => k + 1), AUTO_REFRESH_MS);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;

    const path = debouncedQuery
      ? `/api/emails/search?tab=${tab}&q=${encodeURIComponent(debouncedQuery)}`
      : `/api/emails?tab=${tab}`;

    Promise.all([api<EmailListResponse>(path), api<EmailCounts>("/api/emails/counts")])
      .then(([list, newCounts]) => {
        if (cancelled) return;
        setEmails(list.items);
        setCounts(newCounts);
        setError(null);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : "Could not load emails");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [user, tab, debouncedQuery, refreshKey]);

  function changeTab(newTab: Tab) {
    if (newTab === tab) return;
    setTab(newTab);
    setEmails([]);
    setLoading(true);
  }

  async function toggleStar(email: EmailListItem) {
    const starred = !email.starred;
    setEmails((prev) => prev.map((e) => (e.id === email.id ? { ...e, starred } : e)));

    try {
      await api(`/api/emails/${email.id}/star`, {
        method: "PATCH",
        body: JSON.stringify({ starred }),
      });
    } catch {
      setEmails((prev) => prev.map((e) => (e.id === email.id ? { ...e, starred: !starred } : e)));
      setError("Could not update the star. Please try again.");
    }
  }

  if (userError) {
    return <p className="p-8 text-sm text-red-600">{userError}</p>;
  }

  if (!user) {
    return <Spinner />;
  }

  return (
    <div className="flex min-h-screen">
      <Sidebar user={user} counts={counts} activeTab={tab} onTabChange={changeTab} />

      <main className="min-w-0 flex-1 px-6 py-5">
        <div className="flex items-center gap-3">
          <SearchBar value={query} onChange={setQuery} />
          <button
            type="button"
            onClick={() => setRefreshKey((k) => k + 1)}
            aria-label="Refresh"
            className="rounded-full p-2 text-gray-400 transition hover:bg-gray-50 hover:text-gray-600"
          >
            <RefreshCw size={16} />
          </button>
        </div>

        {error && (
          <p className="mt-4 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>
        )}

        <div className="mt-4">
          {loading && emails.length === 0 ? (
            <Spinner />
          ) : emails.length === 0 ? (
            <EmptyState
              icon={tab === "scheduled" ? <Inbox size={32} /> : <Send size={32} />}
              title={
                debouncedQuery
                  ? "No matching emails"
                  : tab === "scheduled"
                    ? "No scheduled emails"
                    : "No sent emails yet"
              }
              description={
                debouncedQuery
                  ? "Try a different search."
                  : tab === "scheduled"
                    ? "Click Compose to schedule your first campaign."
                    : "Emails appear here once they are sent."
              }
            />
          ) : (
            <ul>
              {emails.map((email) => (
                <EmailRow
                  key={email.id}
                  email={email}
                  showSentTime={tab === "sent"}
                  onToggleStar={toggleStar}
                />
              ))}
            </ul>
          )}
        </div>
      </main>
    </div>
  );
}