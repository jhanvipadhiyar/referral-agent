"use client";

import {
  Activity,
  BriefcaseBusiness,
  Building2,
  CircleHelp,
  LayoutDashboard,
  Settings,
  Sparkles,
  UserRound,
} from "lucide-react";
import type { AppMode } from "@/lib/types";

export type NavKey = "Overview" | "Opportunities" | "Activity" | "Profile" | "Configure";

export function Sidebar({
  mode,
  onModeChange,
  activeNav,
  onNavChange,
  displayName,
  onOpenHelp,
}: {
  mode: AppMode;
  onModeChange: (mode: AppMode) => void;
  activeNav: NavKey;
  onNavChange: (nav: NavKey) => void;
  displayName: string;
  onOpenHelp: () => void;
}) {
  const isSales = mode === "project_sales";
  const initials = (displayName || "HA")
    .split(/\s+/)
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  const navItems: Array<{ key: NavKey; label: string; icon: typeof LayoutDashboard }> = [
    { key: "Overview", label: "Overview", icon: LayoutDashboard },
    { key: "Opportunities", label: isSales ? "Leads & Projects" : "Jobs", icon: isSales ? Building2 : BriefcaseBusiness },
    { key: "Activity", label: isSales ? "Sales Pipeline" : "My Activity", icon: Activity },
    { key: "Profile", label: isSales ? "Services & ICP" : "Profile", icon: UserRound },
    { key: "Configure", label: "Configure", icon: Settings },
  ];

  return (
    <aside className="sidebar">
      <div className="brand">
        <div className="brand-mark"><Sparkles size={18} /></div>
        <span>Happpy</span>
      </div>

      <div className="mode-switcher" role="group" aria-label="Workspace mode">
        <button
          type="button"
          className={!isSales ? "active" : ""}
          onClick={() => onModeChange("job_search")}
        >
          Job Search
        </button>
        <button
          type="button"
          className={isSales ? "active" : ""}
          onClick={() => onModeChange("project_sales")}
        >
          Project Sales
        </button>
      </div>

      <nav className="nav-list" aria-label="Main navigation">
        {navItems.map(({ key, label, icon: Icon }) => (
          <button
            type="button"
            key={key}
            className={`nav-item ${activeNav === key ? "active" : ""}`}
            aria-label={label}
            onClick={() => onNavChange(key)}
          >
            <Icon size={18} />
            <span>{label}</span>
          </button>
        ))}
      </nav>

      <div className="sidebar-bottom">
        <button type="button" className="nav-item" onClick={onOpenHelp}>
          <CircleHelp size={18} />
          <span>Help & support</span>
        </button>
        <button type="button" className="nav-item" onClick={() => onNavChange("Configure")}>
          <Settings size={18} />
          <span>Settings</span>
        </button>
        <div className="profile">
          <div className="avatar">{initials}</div>
          <div className="profile-copy">
            <strong>{displayName || "Your workspace"}</strong>
            <span>{isSales ? "Project Sales mode" : "Job Search mode"}</span>
          </div>
        </div>
      </div>
    </aside>
  );
}
