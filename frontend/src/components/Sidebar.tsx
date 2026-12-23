import Link from "next/link";
import type { ReactNode } from "react";
import { Clock, Send } from "lucide-react";
import type { EmailCounts, Tab, User } from "@/types/api";
import { UserMenu } from "./UserMenu";

type Props = {
  user: User;
  counts: EmailCounts | null;
  activeTab: Tab;
  onTabChange: (tab: Tab) => void;
};

export function Sidebar({ user, counts, activeTab, onTabChange }: Props) {
  return (
    <aside className="flex w-64 shrink-0 flex-col gap-4 border-r border-gray-100 px-4 py-5">
      <p className="px-1 text-xl font-bold tracking-tight text-gray-900">Scheduler</p>

      <UserMenu user={user} />

      <Link
        href="/compose"
        className="rounded-full border border-green-600 py-2 text-center text-sm font-medium text-green-700 transition hover:bg-green-50"
      >
        Compose
      </Link>

      <nav>
        <p className="mb-2 px-3 text-xs uppercase tracking-wide text-gray-400">Core</p>
        <NavItem
          icon={<Clock size={16} />}
          label="Scheduled"
          count={counts?.scheduled}
          active={activeTab === "scheduled"}
          onClick={() => onTabChange("scheduled")}
        />
        <NavItem
          icon={<Send size={16} />}
          label="Sent"
          count={counts?.sent}
          active={activeTab === "sent"}
          onClick={() => onTabChange("sent")}
        />
      </nav>
    </aside>
  );
}

function NavItem({
  icon,
  label,
  count,
  active,
  onClick,
}: {
  icon: ReactNode;
  label: string;
  count?: number;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm transition ${
        active ? "bg-green-50 font-medium text-gray-900" : "text-gray-600 hover:bg-gray-50"
      }`}
    >
      {icon}
      <span className="flex-1 text-left">{label}</span>
      <span className="text-xs text-gray-400">{count ?? ""}</span>
    </button>
  );
}