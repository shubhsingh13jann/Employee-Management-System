import React, { useState, useEffect, useMemo } from "react";
import { createPortal } from "react-dom";
import api from "../../../api/axios";

export interface AuditTrailLogItem {
  id: number | string;
  user_id: number | string;
  action_type: string;
  field_name?: string | null;
  old_value?: string | null;
  new_value?: string | null;
  details: string;
  performed_by?: string | null;
  performer_name?: string;
  performer_email?: string;
  performer_role?: string;
  performer_image?: string;
  created_at: string;
}

export interface ProjectAuditProject {
  id: number | string;
  project_code?: string;
  title: string;
  department_name?: string;
  supervisor_name?: string;
  status?: string;
  budget?: number | string;
  start_date?: string;
  target_date?: string;
  is_blocked?: boolean | number;
  blocker_status?: string;
  blocker_notes?: string;
}

export interface ProjectAuditTrailDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  project: ProjectAuditProject | null;
}

type FilterCategory = "all" | "status" | "deadline" | "budget" | "supervisor" | "blocker";

export const ProjectAuditTrailDrawer: React.FC<ProjectAuditTrailDrawerProps> = ({
  isOpen,
  onClose,
  project,
}) => {
  const [logs, setLogs] = useState<AuditTrailLogItem[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<FilterCategory>("all");
  const [searchQuery, setSearchQuery] = useState<string>("");

  useEffect(() => {
    if (isOpen && project?.id) {
      fetchAuditTrail();

      const handleKeyDown = (e: KeyboardEvent) => {
        if (e.key === "Escape") onClose();
      };
      window.addEventListener("keydown", handleKeyDown);
      const originalOverflow = document.body.style.overflow;
      document.body.style.overflow = "hidden";

      return () => {
        window.removeEventListener("keydown", handleKeyDown);
        document.body.style.overflow = originalOverflow;
      };
    } else {
      setLogs([]);
      setError(null);
      setSelectedCategory("all");
      setSearchQuery("");
    }
  }, [isOpen, project?.id]);

  const fetchAuditTrail = async () => {
    if (!project?.id) return;
    try {
      setLoading(true);
      setError(null);
      const res = await api.get(`/api/admin/projects/${project.id}/audit-trail`);
      if (res.data.status) {
        setLogs(res.data.audit_trail || []);
      } else {
        setError(res.data.error || "Failed to load project audit trail");
      }
    } catch (err: any) {
      setError(err.response?.data?.error || "Error connecting to audit service");
    } finally {
      setLoading(false);
    }
  };

  const categorizeLog = (log: AuditTrailLogItem): FilterCategory => {
    const act = (log.action_type || "").toLowerCase();
    const fld = (log.field_name || "").toLowerCase();
    const det = (log.details || "").toLowerCase();

    if (act.includes("budget") || fld.includes("budget") || act.includes("expense") || det.includes("expenditure")) {
      return "budget";
    }
    if (act.includes("deadline") || act.includes("target date") || fld.includes("target_date") || det.includes("deadline")) {
      return "deadline";
    }
    if (act.includes("supervisor") || fld.includes("lead_supervisor") || act.includes("squad") || det.includes("supervisor")) {
      return "supervisor";
    }
    if (act.includes("blocker") || fld.includes("is_blocked") || det.includes("blocked") || det.includes("escalat")) {
      return "blocker";
    }
    if (act.includes("status") || act.includes("lifecycle") || fld.includes("status")) {
      return "status";
    }
    return "all";
  };

  const categoryCounts = useMemo(() => {
    const counts = {
      all: logs.length,
      status: 0,
      deadline: 0,
      budget: 0,
      supervisor: 0,
      blocker: 0,
    };
    logs.forEach((log) => {
      const cat = categorizeLog(log);
      if (cat !== "all") {
        counts[cat] = (counts[cat] || 0) + 1;
      }
    });
    return counts;
  }, [logs]);

  const filteredLogs = useMemo(() => {
    return logs.filter((log) => {
      if (selectedCategory !== "all" && categorizeLog(log) !== selectedCategory) {
        return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchAct = log.action_type.toLowerCase().includes(q);
        const matchDet = log.details.toLowerCase().includes(q);
        const matchPerf = (log.performer_name || "").toLowerCase().includes(q);
        const matchFld = (log.field_name || "").toLowerCase().includes(q);
        const matchOld = (log.old_value || "").toLowerCase().includes(q);
        const matchNew = (log.new_value || "").toLowerCase().includes(q);
        return matchAct || matchDet || matchPerf || matchFld || matchOld || matchNew;
      }
      return true;
    });
  }, [logs, selectedCategory, searchQuery]);

  const getLogVisual = (log: AuditTrailLogItem) => {
    const cat = categorizeLog(log);
    switch (cat) {
      case "budget":
        return {
          icon: "bi-cash-stack",
          bg: "bg-emerald-50 text-emerald-700 border-emerald-200",
          nodeBg: "bg-emerald-600 text-white shadow-emerald-500/20",
          badge: "Budget Adjustment",
        };
      case "deadline":
        return {
          icon: "bi-calendar-event-fill",
          bg: "bg-amber-50 text-amber-800 border-amber-200",
          nodeBg: "bg-amber-500 text-white shadow-amber-500/20",
          badge: "Deadline Modification",
        };
      case "supervisor":
        return {
          icon: "bi-person-badge-fill",
          bg: "bg-purple-50 text-purple-700 border-purple-200",
          nodeBg: "bg-purple-600 text-white shadow-purple-500/20",
          badge: "Supervisor Reassignment",
        };
      case "blocker":
        return {
          icon: "bi-shield-exclamation",
          bg: "bg-rose-50 text-rose-700 border-rose-200",
          nodeBg: "bg-rose-600 text-white shadow-rose-500/20",
          badge: "Risk & Blocker Telemetry",
        };
      case "status":
      default:
        return {
          icon: "bi-arrow-repeat",
          bg: "bg-indigo-50 text-indigo-700 border-indigo-200",
          nodeBg: "bg-indigo-600 text-white shadow-indigo-500/20",
          badge: "Lifecycle Transition",
        };
    }
  };

  const formatTimestamp = (dateStr: string) => {
    try {
      const d = new Date(dateStr);
      return {
        formatted: d.toLocaleDateString("en-US", {
          month: "short",
          day: "numeric",
          year: "numeric",
          hour: "2-digit",
          minute: "2-digit",
        }),
        relative: getRelativeTimeString(d),
      };
    } catch {
      return { formatted: dateStr, relative: "" };
    }
  };

  const getRelativeTimeString = (date: Date) => {
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMins = Math.floor(diffMs / (1000 * 60));
    const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
    const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));

    if (diffMins < 1) return "Just now";
    if (diffMins < 60) return `${diffMins}m ago`;
    if (diffHours < 24) return `${diffHours}h ago`;
    if (diffDays === 1) return "Yesterday";
    if (diffDays < 30) return `${diffDays}d ago`;
    return `${Math.floor(diffDays / 30)}mo ago`;
  };

  const handleExportCSV = () => {
    if (!logs.length || !project) return;
    const headers = ["Log ID", "Date", "Action Type", "Field", "Previous Value", "New Value", "Details", "Performed By", "Email"];
    const rows = logs.map((l) => [
      l.id,
      new Date(l.created_at).toISOString(),
      `"${(l.action_type || "").replace(/"/g, '""')}"`,
      `"${(l.field_name || "").replace(/"/g, '""')}"`,
      `"${(l.old_value || "").replace(/"/g, '""')}"`,
      `"${(l.new_value || "").replace(/"/g, '""')}"`,
      `"${(l.details || "").replace(/"/g, '""')}"`,
      `"${(l.performer_name || l.performed_by || "Admin").replace(/"/g, '""')}"`,
      `"${(l.performer_email || "").replace(/"/g, '""')}"`,
    ]);

    const csvContent = "data:text/csv;charset=utf-8," + [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `project_audit_${project.project_code || "PRJ-" + project.id}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  if (!isOpen || !project) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[10000] bg-slate-950/60 backdrop-blur-xs overscroll-contain animate-in fade-in duration-150"
      onClick={onClose}
    >
      {/* Centered strictly within the right-side content portion (offsetting sidebar on md+) */}
      <div className="fixed inset-y-0 right-0 left-0 md:left-[240px] flex items-center justify-center p-3 sm:p-4 pointer-events-none">
        <div
          className="w-full max-w-[880px] max-h-[92vh] bg-white rounded-2xl sm:rounded-3xl shadow-2xl border border-slate-200/90 flex flex-col overflow-hidden animate-in zoom-in-95 duration-150 pointer-events-auto"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Header with Fluid Pastel Wave Background matching Executive Modal Suite */}
          <div className="relative px-3.5 sm:px-4 py-3 sm:py-3.5 bg-white flex items-center justify-between border-b border-slate-200 overflow-hidden shrink-0">
            {/* Top-Right Fluid Pastel Wave Background */}
            <div className="absolute top-0 right-0 w-[360px] sm:w-[460px] h-full pointer-events-none overflow-hidden z-0">
              <svg
                viewBox="0 0 500 74"
                fill="none"
                preserveAspectRatio="none"
                className="w-full h-full"
              >
                <defs>
                  <mask id="auditModalWaveFadeMask">
                    <linearGradient id="auditModalWaveFadeGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                      <stop offset="0%" stopColor="black" />
                      <stop offset="18%" stopColor="white" />
                      <stop offset="100%" stopColor="white" />
                    </linearGradient>
                    <rect width="500" height="74" fill="url(#auditModalWaveFadeGrad)" />
                  </mask>

                  <linearGradient id="auditModalWaveGrad1" x1="0%" y1="0%" x2="100%" y2="70%">
                    <stop offset="0%" stopColor="#E0E7FF" stopOpacity="0.2" />
                    <stop offset="30%" stopColor="#D7E0FC" stopOpacity="0.85" />
                    <stop offset="65%" stopColor="#E0E7FE" stopOpacity="0.9" />
                    <stop offset="100%" stopColor="#EDE9FE" stopOpacity="0.7" />
                  </linearGradient>

                  <linearGradient id="auditModalWaveGrad2" x1="15%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor="#D8E2FB" stopOpacity="0.3" />
                    <stop offset="30%" stopColor="#C7D2FE" stopOpacity="0.85" />
                    <stop offset="60%" stopColor="#DDD6FE" stopOpacity="0.9" />
                    <stop offset="85%" stopColor="#E9D5FF" stopOpacity="0.85" />
                    <stop offset="100%" stopColor="#F3E8FF" stopOpacity="0.4" />
                  </linearGradient>

                  <linearGradient id="auditModalWaveGrad3" x1="30%" y1="10%" x2="95%" y2="100%">
                    <stop offset="0%" stopColor="#E0F2FE" stopOpacity="0.5" />
                    <stop offset="45%" stopColor="#DDD6FE" stopOpacity="0.75" />
                    <stop offset="100%" stopColor="#C4B5FD" stopOpacity="0.7" />
                  </linearGradient>
                </defs>

                <g mask="url(#auditModalWaveFadeMask)">
                  <path
                    d="M0 26 C60 10 120 8 180 18 C245 28 305 50 370 38 C425 28 465 10 500 20 V0 H0 Z"
                    fill="url(#auditModalWaveGrad1)"
                  />
                  <path
                    d="M0 50 C80 34 145 12 215 10 C280 8 330 32 390 44 C445 54 475 38 500 28 V0 H0 Z"
                    fill="url(#auditModalWaveGrad2)"
                  />
                  <path
                    d="M130 38 C195 26 260 48 325 56 C385 64 445 50 500 38 V8 C470 20 420 18 370 24 C310 34 235 32 130 38 Z"
                    fill="url(#auditModalWaveGrad3)"
                    opacity="0.75"
                  />
                </g>
              </svg>
            </div>

            {/* Left: Squircle Clock Icon + Project Information */}
            <div className="flex items-center gap-3 relative z-10 min-w-0">
              <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl bg-gradient-to-br from-indigo-500 via-indigo-600 to-purple-700 text-white flex items-center justify-center font-bold text-lg sm:text-xl shadow-md shadow-indigo-500/20 shrink-0 border border-white/20">
                <i className="bi bi-clock-history text-amber-300"></i>
              </div>

              <div className="min-w-0">
                {/* Project Title + PRJ-ID Pill */}
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="font-bold text-[13.5px] sm:text-[14.5px] text-slate-900 mb-0 tracking-tight leading-tight truncate">
                    {project.title}
                  </h3>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold font-mono bg-indigo-50 text-indigo-700 border border-indigo-100 shadow-2xs">
                    {project.project_code || `PRJ-${String(project.id).padStart(4, "0")}`}
                  </span>
                </div>

                {/* Subtitle Line with Department & Description */}
                <div className="text-[10.5px] sm:text-[11px] text-slate-400 mb-1 font-normal leading-tight truncate mt-0.5 flex items-center gap-1.5 flex-wrap">
                  {project.department_name && (
                    <span className="flex items-center gap-1 font-medium text-slate-500">
                      <i className="bi bi-building text-[9.5px] text-indigo-500"></i>
                      <span>{project.department_name}</span>
                    </span>
                  )}
                  {project.department_name && <span>•</span>}
                  <span>Immutable historical change ledger & differential audit</span>
                </div>

                {/* Meta Pills */}
                <div className="flex items-center gap-1.5 flex-wrap">
                  <div className="inline-flex items-center gap-1 px-2 py-0.2 rounded-md text-[9.5px] font-bold bg-emerald-50/80 text-emerald-700 border border-emerald-200/90 shadow-2xs">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shadow-xs shadow-emerald-500/50"></span>
                    <span>{logs.length} Recorded Changes</span>
                  </div>
                  <div className="inline-flex items-center gap-1 px-2 py-0.2 rounded-md text-[9.5px] font-bold bg-indigo-50/80 text-indigo-700 border border-indigo-200/90 shadow-2xs">
                    <i className="bi bi-shield-check text-[9px] text-indigo-600"></i>
                    <span>Immutable Audit Trail</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Right: Export CSV, Refresh & Close Button */}
            <div className="flex items-center gap-1.5 shrink-0 relative z-10">
              <button
                type="button"
                onClick={handleExportCSV}
                disabled={logs.length === 0}
                className="px-2.5 py-1.5 rounded-xl bg-white hover:bg-slate-50 text-slate-700 hover:text-slate-900 border border-slate-200/90 shadow-2xs text-[11px] font-semibold transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
                title="Export Audit Trail to CSV"
              >
                <i className="bi bi-file-earmark-spreadsheet text-indigo-600 text-xs"></i>
                <span className="hidden sm:inline">Export CSV</span>
              </button>
              <button
                type="button"
                onClick={fetchAuditTrail}
                className="w-8 h-8 rounded-xl bg-white hover:bg-slate-50 text-slate-500 hover:text-indigo-600 border border-slate-200/90 shadow-2xs flex items-center justify-center transition-all cursor-pointer text-xs"
                title="Refresh Audit Ledger"
              >
                <i className="bi bi-arrow-clockwise text-xs"></i>
              </button>
              <button
                type="button"
                onClick={onClose}
                className="w-8 h-8 rounded-xl bg-white hover:bg-slate-50 text-slate-400 hover:text-slate-600 border border-slate-200/90 shadow-2xs flex items-center justify-center transition-all cursor-pointer text-xs"
                title="Close Audit Trail"
                aria-label="Close"
              >
                <i className="bi bi-x-lg text-xs"></i>
              </button>
            </div>
          </div>

          {/* Executive Telemetry HUD Grid matching In-View Tasks, Budget HUD & Milestones Modals */}
          <div className="bg-slate-50/60 border-b border-slate-200/80 px-3.5 sm:px-4 py-2.5 grid grid-cols-2 md:grid-cols-4 gap-2.5 shrink-0">
            {/* 1. Total Events */}
            <div className="p-2 sm:p-2.5 rounded-xl bg-white border border-slate-200/80 shadow-2xs">
              <div className="flex items-center justify-between text-[9px] font-bold uppercase tracking-wider text-slate-400 mb-0.5">
                <span>Total Events</span>
                <i className="bi bi-journal-text text-indigo-500 text-xs"></i>
              </div>
              <div className="text-[13.5px] sm:text-[14.5px] font-extrabold text-slate-900 tracking-tight leading-tight">
                {logs.length}
              </div>
              <div className="text-[9.5px] text-slate-400 mt-0.5">
                Immutable audit records
              </div>
            </div>

            {/* 2. Status Shifts */}
            <div className="p-2 sm:p-2.5 rounded-xl bg-white border border-slate-200/80 shadow-2xs">
              <div className="flex items-center justify-between text-[9px] font-bold uppercase tracking-wider text-slate-400 mb-0.5">
                <span>Status Shifts</span>
                <i className="bi bi-arrow-repeat text-indigo-500 text-xs"></i>
              </div>
              <div className="text-[13.5px] sm:text-[14.5px] font-extrabold text-indigo-700 tracking-tight leading-tight">
                {categoryCounts.status}
              </div>
              <div className="text-[9.5px] text-slate-400 mt-0.5">
                Lifecycle transitions
              </div>
            </div>

            {/* 3. Deadlines */}
            <div className="p-2 sm:p-2.5 rounded-xl bg-white border border-slate-200/80 shadow-2xs">
              <div className="flex items-center justify-between text-[9px] font-bold uppercase tracking-wider text-slate-400 mb-0.5">
                <span>Deadline Diffs</span>
                <i className="bi bi-calendar-event text-amber-500 text-xs"></i>
              </div>
              <div className="text-[13.5px] sm:text-[14.5px] font-extrabold text-amber-700 tracking-tight leading-tight">
                {categoryCounts.deadline}
              </div>
              <div className="text-[9.5px] text-slate-400 mt-0.5">
                Schedule modifications
              </div>
            </div>

            {/* 4. Budget Diffs */}
            <div className="p-2 sm:p-2.5 rounded-xl bg-white border border-slate-200/80 shadow-2xs">
              <div className="flex items-center justify-between text-[9px] font-bold uppercase tracking-wider text-slate-400 mb-0.5">
                <span>Budget Diffs</span>
                <i className="bi bi-cash-stack text-emerald-500 text-xs"></i>
              </div>
              <div className="text-[13.5px] sm:text-[14.5px] font-extrabold text-emerald-700 tracking-tight leading-tight">
                {categoryCounts.budget}
              </div>
              <div className="text-[9.5px] text-slate-400 mt-0.5">
                {categoryCounts.blocker > 0 ? `${categoryCounts.blocker} blocker alerts` : "Capital & spend tracking"}
              </div>
            </div>
          </div>

          {/* Filter & Search Toolbar matching In-View Tasks & Budget HUD */}
          <div className="px-3.5 sm:px-4 py-2.5 border-b border-slate-200/80 flex flex-wrap items-center justify-between gap-2.5 shrink-0 bg-white">
            {/* Category Filter Chips */}
            <div className="flex items-center gap-1.5 flex-wrap">
              {(
                [
                  { id: "all", label: "All Events", icon: null, count: categoryCounts.all },
                  { id: "status", label: "Status", icon: "bi-arrow-repeat", count: categoryCounts.status },
                  { id: "deadline", label: "Deadlines", icon: "bi-calendar-event", count: categoryCounts.deadline },
                  { id: "budget", label: "Budget", icon: "bi-cash-stack", count: categoryCounts.budget },
                  { id: "supervisor", label: "Supervisor", icon: "bi-person-badge", count: categoryCounts.supervisor },
                  { id: "blocker", label: "Blockers", icon: "bi-shield-slash", count: categoryCounts.blocker },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setSelectedCategory(f.id)}
                  className={`px-2.5 sm:px-3 py-1.5 rounded-xl text-xs font-semibold border flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
                    selectedCategory === f.id
                      ? "bg-indigo-600 text-white border-indigo-600 shadow-sm"
                      : "bg-white text-slate-600 border-slate-200/90 hover:bg-slate-50 hover:text-slate-900"
                  }`}
                >
                  {f.icon && <i className={`bi ${f.icon} text-[11px]`}></i>}
                  <span>{f.label}</span>
                  <span
                    className={`px-1.5 py-0.2 rounded-full text-[9px] font-bold ${
                      selectedCategory === f.id
                        ? "bg-white/20 text-white"
                        : "bg-slate-100 text-slate-600"
                    }`}
                  >
                    {f.count}
                  </span>
                </button>
              ))}
            </div>

            {/* Search Box */}
            <div className="relative min-w-[200px] sm:min-w-[240px]">
              <i className="bi bi-search absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-xs"></i>
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search action, performer, or diff..."
                className="w-full text-xs pl-8 pr-8 py-1.5 rounded-xl bg-slate-50/70 border border-slate-200/80 text-slate-800 placeholder-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all shadow-2xs"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 text-xs cursor-pointer"
                >
                  <i className="bi bi-x-lg text-[10px]"></i>
                </button>
              )}
            </div>
          </div>

          {/* Modal Scrollable Content */}
          <div className="flex-1 overflow-y-auto p-3.5 sm:p-4 bg-slate-50/40">
            {loading ? (
              <div className="py-16 text-center text-slate-400 space-y-2.5">
                <div className="w-7 h-7 border-2 border-indigo-600 border-t-transparent rounded-full animate-spin mx-auto"></div>
                <p className="text-xs font-medium mb-0">Querying enterprise immutable audit trail...</p>
              </div>
            ) : error ? (
              <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center gap-2 shadow-2xs">
                <i className="bi bi-exclamation-triangle-fill text-rose-600 text-sm"></i>
                <span className="font-medium">{error}</span>
              </div>
            ) : filteredLogs.length === 0 ? (
              <div className="p-10 text-center bg-white rounded-2xl border border-dashed border-slate-200 shadow-2xs">
                <div className="w-11 h-11 mx-auto mb-3 rounded-xl bg-purple-50 border border-purple-100 text-indigo-600 flex items-center justify-center text-lg shadow-2xs">
                  <i className="bi bi-journal-x"></i>
                </div>
                <h4 className="text-[13px] font-bold text-slate-900 mb-1 tracking-tight">No Audit Records Found</h4>
                <p className="text-[11px] text-slate-400 max-w-xs mx-auto leading-relaxed mb-0">
                  {searchQuery || selectedCategory !== "all"
                    ? "No change logs match your current filter criteria. Try resetting the filters."
                    : "No modifications have been recorded for this initiative yet."}
                </p>
                {(searchQuery || selectedCategory !== "all") && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedCategory("all");
                      setSearchQuery("");
                    }}
                    className="mt-3.5 px-4 py-1.5 rounded-xl text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm shadow-indigo-600/20 transition-all cursor-pointer"
                  >
                    Reset All Filters
                  </button>
                )}
              </div>
            ) : (
              <div className="relative pl-7 space-y-3.5 before:content-[''] before:absolute before:left-3 before:top-3 before:bottom-3 before:w-[1.5px] before:bg-slate-200/80">
                {filteredLogs.map((log) => {
                  const visual = getLogVisual(log);
                  const { formatted, relative } = formatTimestamp(log.created_at);
                  const hasDiff = (log.old_value !== null && log.old_value !== undefined) || (log.new_value !== null && log.new_value !== undefined);

                  return (
                    <div key={log.id} className="relative group">
                      {/* Timeline Node Icon */}
                      <div
                        className={`absolute -left-7 top-3 w-6.5 h-6.5 rounded-xl flex items-center justify-center text-xs shadow-sm z-10 border border-white/20 transition-transform group-hover:scale-105 ${visual.nodeBg}`}
                      >
                        <i className={`bi ${visual.icon} text-[10.5px]`}></i>
                      </div>

                      {/* Event Card */}
                      <div className="bg-white border border-slate-200/90 rounded-2xl p-3.5 sm:p-4 shadow-2xs hover:border-slate-300 transition-all">
                        {/* Top Header: Action Type, Badge & Timestamps */}
                        <div className="flex items-start justify-between gap-2 mb-2">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold border shadow-2xs ${visual.bg}`}>
                              {log.action_type}
                            </span>
                            {log.field_name && (
                              <span className="px-2 py-0.5 rounded-md text-[9.5px] font-mono bg-slate-50 text-slate-600 border border-slate-200/80 shadow-2xs">
                                field: {log.field_name}
                              </span>
                            )}
                          </div>
                          <div className="text-right shrink-0">
                            <span className="text-[10.5px] font-bold text-slate-700 block">
                              {formatted}
                            </span>
                            <span className="text-[9.5px] text-slate-400 block font-medium">
                              {relative}
                            </span>
                          </div>
                        </div>

                        {/* Before / After Diff Visual Component */}
                        {hasDiff && (
                          <div className="my-2.5 p-2.5 sm:p-3 rounded-xl bg-slate-50/70 border border-slate-200/80 space-y-1.5">
                            <div className="text-[9.5px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                              <i className="bi bi-arrow-left-right text-indigo-500"></i>
                              <span>Modification Difference</span>
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                              <div className="p-2 rounded-xl bg-rose-50/80 border border-rose-200/80 text-rose-900 shadow-2xs">
                                <span className="text-[9.5px] font-bold text-rose-600 uppercase tracking-wider block mb-0.5 flex items-center gap-1">
                                  <i className="bi bi-dash-circle-fill"></i> Previous
                                </span>
                                <div className="font-mono text-[11px] font-semibold truncate" title={log.old_value || "None"}>
                                  {log.old_value || <span className="italic text-slate-400">None</span>}
                                </div>
                              </div>
                              <div className="p-2 rounded-xl bg-emerald-50/80 border border-emerald-200/80 text-emerald-900 shadow-2xs">
                                <span className="text-[9.5px] font-bold text-emerald-600 uppercase tracking-wider block mb-0.5 flex items-center gap-1">
                                  <i className="bi bi-plus-circle-fill"></i> New
                                </span>
                                <div className="font-mono text-[11px] font-semibold truncate" title={log.new_value || "None"}>
                                  {log.new_value || <span className="italic text-slate-400">None</span>}
                                </div>
                              </div>
                            </div>
                          </div>
                        )}

                        {/* Event Narrative Details */}
                        <p className="text-xs text-slate-600 mb-3 leading-relaxed">
                          {log.details}
                        </p>

                        {/* Performer Footer Strip */}
                        <div className="pt-2.5 border-t border-slate-200/70 flex items-center justify-between text-[11px] text-slate-500">
                          <div className="flex items-center gap-2">
                            {log.performer_image ? (
                              <img
                                src={log.performer_image}
                                alt={log.performer_name || "Performer"}
                                className="w-5.5 h-5.5 rounded-lg object-cover border border-slate-200 shrink-0 shadow-2xs"
                              />
                            ) : (
                              <div className="w-5.5 h-5.5 rounded-lg bg-gradient-to-br from-indigo-500 to-purple-600 text-white flex items-center justify-center font-bold text-[9.5px] shrink-0 shadow-2xs border border-white/20">
                                {(log.performer_name || "A").charAt(0).toUpperCase()}
                              </div>
                            )}
                            <div className="flex items-center gap-1.5">
                              <span className="font-bold text-slate-800">
                                {log.performer_name || log.performed_by || "System Admin"}
                              </span>
                              {log.performer_role && (
                                <span className="px-1.5 py-0.2 rounded-md text-[9px] font-bold uppercase bg-slate-100 text-slate-600 border border-slate-200/80 shadow-2xs">
                                  {log.performer_role}
                                </span>
                              )}
                            </div>
                          </div>

                          {log.performer_email && (
                            <span className="text-[10px] font-mono text-slate-400 truncate max-w-[200px]" title={log.performer_email}>
                              {log.performer_email}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Modal Footer matching Executive Tab Standard */}
          <div className="px-3.5 sm:px-4 py-2.5 sm:py-3 bg-white border-t border-slate-200 flex items-center justify-between gap-2 shrink-0">
            <div className="text-[10.5px] text-slate-400 font-medium flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-emerald-500 shadow-xs shadow-emerald-500/50"></span>
              <span>
                SOC2 & Enterprise Audit Logging Compliant • Showing{" "}
                <strong className="text-slate-700">{filteredLogs.length}</strong> of{" "}
                <strong className="text-slate-700">{logs.length}</strong>
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-1.5 rounded-xl text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 shadow-sm shadow-indigo-600/20 transition-all cursor-pointer flex items-center gap-1.5 active:scale-98"
              >
                <span>Done</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};
export default ProjectAuditTrailDrawer;
