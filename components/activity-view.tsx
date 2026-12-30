"use client";

import { useState } from "react";
import { Kanban, List, Plus, Search, Sparkles, Trash2 } from "lucide-react";
import type {
  ActivityItem,
  ActivityRunBy,
  ActivityStatus,
  ActivityTab,
  AppMode,
  PipelineStage,
} from "@/lib/types";
import { getPipelineStages, getStageLabel } from "@/lib/types";

export function ActivityView({
  mode,
  activities,
  tab,
  onTabChange,
  runByFilter,
  onRunByFilterChange,
  statusFilter,
  onStatusFilterChange,
  positiveOnly,
  onPositiveOnlyChange,
  onUpdateActivity,
  onDeleteActivity,
  onPasteLinkRun,
  currency,
}: {
  mode: AppMode;
  activities: ActivityItem[];
  tab: ActivityTab;
  onTabChange: (tab: ActivityTab) => void;
  runByFilter: ActivityRunBy | "All";
  onRunByFilterChange: (value: ActivityRunBy | "All") => void;
  statusFilter: "All statuses" | ActivityStatus;
  onStatusFilterChange: (value: "All statuses" | ActivityStatus) => void;
  positiveOnly: boolean;
  onPositiveOnlyChange: (value: boolean) => void;
  onUpdateActivity: (id: string, updates: Partial<ActivityItem>) => void;
  onDeleteActivity: (id: string) => void;
  onPasteLinkRun: (url: string) => Promise<void>;
  currency: string;
}) {
  const isSales = mode === "project_sales";
  const stages = getPipelineStages(mode);
  const [viewMode, setViewMode] = useState<"kanban" | "table">(isSales ? "kanban" : "table");
  const [search, setSearch] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [pasteOpen, setPasteOpen] = useState(false);
  const [pasteUrl, setPasteUrl] = useState("");
  const [pasteError, setPasteError] = useState("");

  const counts: Record<ActivityTab, number> = {
    "All Activity": activities.length,
    "Upcoming Follow-Ups": activities.filter((a) => a.upcomingFollowUp).length,
    Responses: activities.filter((a) => a.hasResponse).length,
    "Reminder Alerts": activities.filter((a) => a.reminder).length,
  };

  const filtered = activities.filter((item) => {
    const q = search.trim().toLowerCase();
    const matchesTab =
      tab === "All Activity" ||
      (tab === "Upcoming Follow-Ups" && item.upcomingFollowUp) ||
      (tab === "Responses" && item.hasResponse) ||
      (tab === "Reminder Alerts" && item.reminder);
    const matchesSearch =
      !q ||
      item.company.toLowerCase().includes(q) ||
      item.jobTitle.toLowerCase().includes(q) ||
      (item.contactName ?? "").toLowerCase().includes(q);
    const d = item.lastActivityDate.slice(0, 10);
    return (
      matchesTab &&
      matchesSearch &&
      (runByFilter === "All" || item.runBy === runByFilter) &&
      (statusFilter === "All statuses" || item.status === statusFilter) &&
      (!positiveOnly || item.responseSentiment === "Positive") &&
      (!fromDate || d >= fromDate) &&
      (!toDate || d <= toDate)
    );
  });

  const handlePasteSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    try {
      const parsed = new URL(pasteUrl.trim());
      if (parsed.protocol !== "https:") throw new Error("HTTPS required");
    } catch {
      setPasteError("Enter a valid HTTPS URL.");
      return;
    }
    setPasteError("");
    await onPasteLinkRun(pasteUrl.trim());
    setPasteUrl("");
    setPasteOpen(false);
  };

  const totalDealValue = isSales
    ? filtered.reduce((sum, item) => sum + (item.dealValue ?? 0), 0)
    : 0;

  return (
    <section className="activity-module">
      <div className="activity-page-heading">
        <div>
          <p className="eyebrow">{isSales ? "CRM & deal stages" : "Application tracking"}</p>
          <h2>{isSales ? "Sales Pipeline" : "My Activity"}</h2>
          <p>
            {isSales
              ? "Move leads from first touch through discovery, proposal, and close."
              : "Track applications, referrals, follow-ups, and interviews in one place."}
          </p>
        </div>
        <div className="activity-heading-pills">
          {isSales && (
            <span className="activity-total">
              {currency} {totalDealValue.toLocaleString()} value
            </span>
          )}
          <span className="activity-total">{activities.length} tracked</span>
        </div>
      </div>

      <div className="activity-toolbar">
        <label className="activity-search">
          <Search size={17} />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search company, role/project, or contact"
          />
        </label>
        <div className="segmented">
          <button
            type="button"
            className={viewMode === "table" ? "selected" : ""}
            onClick={() => setViewMode("table")}
          >
            <List size={13} /> Table
          </button>
          <button
            type="button"
            className={viewMode === "kanban" ? "selected" : ""}
            onClick={() => setViewMode("kanban")}
          >
            <Kanban size={13} /> Board
          </button>
        </div>
        <button type="button" className="add-button" onClick={() => setPasteOpen((v) => !v)}>
          <Plus size={16} /> Paste Link
        </button>
      </div>

      {pasteOpen && (
        <form className="activity-paste-form" onSubmit={handlePasteSubmit}>
          <div>
            <label htmlFor="activity-job-url">
              {isSales ? "Paste a lead, Upwork, RFP, or company URL" : "Paste a LinkedIn, Naukri, Indeed, or careers link"}
            </label>
            <p>Analyzes with Gemini and opens Run Agent to review & find contacts.</p>
          </div>
          <div className="activity-paste-controls">
            <input
              id="activity-job-url"
              type="url"
              required
              value={pasteUrl}
              onChange={(e) => {
                setPasteUrl(e.target.value);
                setPasteError("");
              }}
              placeholder="https://..."
            />
            <button className="add-button" type="submit">
              <Sparkles size={15} /> Run Agent
            </button>
          </div>
          {pasteError && <p className="activity-error" role="alert">{pasteError}</p>}
        </form>
      )}

      <div className="activity-tabs" role="tablist" aria-label="Activity tabs">
        {(["All Activity", "Upcoming Follow-Ups", "Responses", "Reminder Alerts"] as const).map((t) => (
          <button
            type="button"
            role="tab"
            aria-selected={tab === t}
            className={tab === t ? "active" : ""}
            key={t}
            onClick={() => onTabChange(t)}
          >
            {t} <span>{counts[t]}</span>
          </button>
        ))}
      </div>

      <section className="activity-filter-panel">
        <div className="activity-filter-heading">
          <div>
            <h3>Filters</h3>
            <p>Narrow by source, status, or date range.</p>
          </div>
          <button
            type="button"
            className="text-button"
            onClick={() => {
              onRunByFilterChange("All");
              onStatusFilterChange("All statuses");
              onPositiveOnlyChange(false);
              setFromDate("");
              setToDate("");
            }}
          >
            Clear filters
          </button>
        </div>
        <div className="activity-filters">
          <label>
            Source
            <select
              value={runByFilter}
              onChange={(e) => onRunByFilterChange(e.target.value as ActivityRunBy | "All")}
            >
              <option value="All">All</option>
              <option value="Agent">Agent</option>
              <option value="Referral">Referral</option>
              <option value="Manual">Manual</option>
            </select>
          </label>
          <label>
            Status
            <select
              value={statusFilter}
              onChange={(e) => onStatusFilterChange(e.target.value as "All statuses" | ActivityStatus)}
            >
              <option>All statuses</option>
              <option>Pending</option>
              <option>Completed</option>
            </select>
          </label>
          <label>
            From Date
            <input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} />
          </label>
          <label>
            To Date
            <input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} />
          </label>
        </div>
        {tab === "Responses" && (
          <label className="positive-response-filter">
            <input
              type="checkbox"
              checked={positiveOnly}
              onChange={(e) => onPositiveOnlyChange(e.target.checked)}
            />
            <span>Positive Responses Only</span>
          </label>
        )}
      </section>

      {viewMode === "kanban" ? (
        <div className="kanban-board" aria-label="Pipeline board">
          {stages.map((stage) => {
            const items = filtered.filter((a) => a.pipelineStage === stage.id);
            const stageValue = isSales
              ? items.reduce((s, a) => s + (a.dealValue ?? 0), 0)
              : 0;
            return (
              <div className="kanban-column" key={stage.id}>
                <div className="kanban-column-head">
                  <strong>{stage.label}</strong>
                  <span>{items.length}{isSales && stageValue > 0 ? ` · ${currency} ${stageValue.toLocaleString()}` : ""}</span>
                </div>
                <div className="kanban-cards">
                  {items.map((item) => (
                    <article className="kanban-card" key={item.id}>
                      <strong>{item.jobTitle}</strong>
                      <small>{item.company}</small>
                      {isSales && typeof item.dealValue === "number" && (
                        <span className="kanban-deal-pill">{currency} {item.dealValue.toLocaleString()}</span>
                      )}
                      {item.contactName && <small>Contact: {item.contactName}</small>}
                      <select
                        aria-label={`Stage for ${item.jobTitle}`}
                        value={item.pipelineStage}
                        onChange={(e) =>
                          onUpdateActivity(item.id, {
                            pipelineStage: e.target.value as PipelineStage,
                            status: ["offer", "won", "archived", "lost"].includes(e.target.value)
                              ? "Completed"
                              : "Pending",
                            lastActivityDate: new Date().toISOString().slice(0, 10),
                          })
                        }
                      >
                        {stages.map((s) => (
                          <option key={s.id} value={s.id}>{s.label}</option>
                        ))}
                      </select>
                      <div className="kanban-card-actions">
                        <label className="mini-toggle">
                          <input
                            type="checkbox"
                            checked={item.upcomingFollowUp}
                            onChange={(e) =>
                              onUpdateActivity(item.id, { upcomingFollowUp: e.target.checked })
                            }
                          />
                          Follow-up
                        </label>
                        <button
                          type="button"
                          className="icon-tiny-btn"
                          aria-label={`Delete ${item.jobTitle}`}
                          onClick={() => onDeleteActivity(item.id)}
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </article>
                  ))}
                  {!items.length && <p className="kanban-empty">No items</p>}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="activity-table-wrap">
          <table className="activity-table">
            <thead>
              <tr>
                <th scope="col">{isSales ? "Lead / Company" : "Job / Company"}</th>
                <th scope="col">Stage</th>
                <th scope="col">Run By</th>
                {isSales && <th scope="col">Deal Value</th>}
                <th scope="col">Reached Out</th>
                <th scope="col">Response</th>
                <th scope="col">Last Activity</th>
                <th scope="col">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length ? (
                filtered.map((item) => (
                  <tr key={item.id}>
                    <td>
                      <div className="activity-job-cell">
                        <div className={`activity-logo logo-${item.logo.toLowerCase()}`}>{item.logo}</div>
                        <div>
                          <strong>{item.jobTitle}</strong>
                          <span>{item.company}{item.contactName ? ` · ${item.contactName}` : ""}</span>
                        </div>
                      </div>
                    </td>
                    <td>
                      <select
                        className="inline-stage-select"
                        value={item.pipelineStage}
                        onChange={(e) =>
                          onUpdateActivity(item.id, {
                            pipelineStage: e.target.value as PipelineStage,
                            status: ["offer", "won", "archived", "lost"].includes(e.target.value)
                              ? "Completed"
                              : "Pending",
                            lastActivityDate: new Date().toISOString().slice(0, 10),
                          })
                        }
                      >
                        {stages.map((s) => (
                          <option key={s.id} value={s.id}>{s.label}</option>
                        ))}
                      </select>
                    </td>
                    <td><span className="run-by-value">{item.runBy}</span></td>
                    {isSales && (
                      <td>
                        {typeof item.dealValue === "number"
                          ? `${currency} ${item.dealValue.toLocaleString()}`
                          : "—"}
                      </td>
                    )}
                    <td>
                      <button
                        type="button"
                        className={`reached-out toggle-pill ${item.reachedOut ? "yes" : "no"}`}
                        onClick={() => onUpdateActivity(item.id, { reachedOut: !item.reachedOut })}
                      >
                        {item.reachedOut ? "Yes" : "No"}
                      </button>
                    </td>
                    <td>
                      <select
                        className="inline-stage-select"
                        value={item.hasResponse ? (item.responseSentiment ?? "Neutral") : "None"}
                        onChange={(e) => {
                          const val = e.target.value;
                          if (val === "None") {
                            onUpdateActivity(item.id, { hasResponse: false, responseSentiment: null });
                          } else {
                            onUpdateActivity(item.id, {
                              hasResponse: true,
                              responseSentiment: val as "Positive" | "Neutral" | "Other",
                            });
                          }
                        }}
                      >
                        <option value="None">No reply</option>
                        <option value="Positive">Positive</option>
                        <option value="Neutral">Neutral</option>
                        <option value="Other">Other</option>
                      </select>
                    </td>
                    <td className="activity-date">{item.lastActivityDate}</td>
                    <td>
                      <button
                        type="button"
                        className="icon-tiny-btn"
                        aria-label={`Delete ${getStageLabel(item.pipelineStage, mode)} item`}
                        onClick={() => onDeleteActivity(item.id)}
                      >
                        <Trash2 size={14} />
                      </button>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td className="activity-empty" colSpan={isSales ? 8 : 7}>
                    No activity tracked yet. Analyze a link or click Ask Referral / Pitch to start tracking.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
