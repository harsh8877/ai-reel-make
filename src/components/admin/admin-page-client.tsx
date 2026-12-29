"use client";

import * as React from "react";
import {
  AlertCircle,
  AlertTriangle,
  Ban,
  Check,
  Database,
  DollarSign,
  Flag,
  Lock,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Users,
  Workflow,
} from "lucide-react";
import { AppHeader } from "@/components/layout/app-header";
import { AuthGate } from "@/components/auth/auth-gate";
import { Button, Card, Skeleton, Tabs, toast } from "@/components/ui";
import {
  ApiError,
  getAdminAiCost,
  getAdminBackups,
  getAdminFailures,
  getAdminJobs,
  getAdminModeration,
  getAdminOverview,
  getAdminReports,
  getAdminUsers,
  moderateProject,
  resolveAdminError,
  setAdminUserBlocked,
  triggerAdminBackup,
  updateAdminReport,
  type AdminBackupRow,
  type AdminErrorEvent,
  type AdminJobRow,
  type AdminModerationProject,
  type AdminOverview,
  type AdminReportRow,
  type AdminUserRow,
} from "@/lib/api";
import { formatFileSize } from "@/lib/format";
import { cn } from "@/lib/cn";

type AdminTab = "overview" | "users" | "jobs" | "failures" | "cost" | "moderation" | "reports" | "backups";

export function AdminPageClient() {
  return (
    <div className="min-h-screen bg-rc-bg text-rc-text">
      <AppHeader />
      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 lg:py-10">
        <AuthGate
          title="Administrator sign-in required"
          description="Only users with the admin role can access ReelCraft operations, moderation, AI cost telemetry, and backups."
        >
          <AdminWorkspace />
        </AuthGate>
      </main>
    </div>
  );
}

function AdminWorkspace() {
  const [tab, setTab] = React.useState<AdminTab>("overview");
  const [status, setStatus] = React.useState<"loading" | "ready" | "forbidden" | "error">("loading");
  const [errorMsg, setErrorMsg] = React.useState("");

  const [overview, setOverview] = React.useState<AdminOverview | null>(null);
  const [users, setUsers] = React.useState<AdminUserRow[]>([]);
  const [jobs, setJobs] = React.useState<AdminJobRow[]>([]);
  const [failedJobs, setFailedJobs] = React.useState<AdminJobRow[]>([]);
  const [failedGens, setFailedGens] = React.useState<
    Array<{
      _id: string;
      type: string;
      status: string;
      prompt: string;
      errorMessage?: string;
      safetyReason?: string;
      userId?: { email?: string } | string;
      updatedAt: string;
    }>
  >([]);
  const [errorEvents, setErrorEvents] = React.useState<AdminErrorEvent[]>([]);
  const [aiCost, setAiCost] = React.useState<{
    dailySiteLedger: Array<{ _id: string; dayKey: string; reservedUsd: number; jobCount: number }>;
    byModel: Array<{ _id: string; totalUsd: number; count: number }>;
    topUsers: Array<{ userId: string; email: string; totalUsd: number; count: number }>;
  } | null>(null);
  const [moderation, setModeration] = React.useState<AdminModerationProject[]>([]);
  const [reports, setReports] = React.useState<AdminReportRow[]>([]);
  const [backups, setBackups] = React.useState<AdminBackupRow[]>([]);
  const [isBackingUp, setIsBackingUp] = React.useState(false);

  const loadAll = React.useCallback(async () => {
    setStatus("loading");
    setErrorMsg("");
    try {
      const [ov, us, jb, fl, cost, mod, rep, bk] = await Promise.all([
        getAdminOverview(),
        getAdminUsers(),
        getAdminJobs(),
        getAdminFailures(),
        getAdminAiCost(),
        getAdminModeration(),
        getAdminReports(),
        getAdminBackups(),
      ]);
      setOverview(ov);
      setUsers(us);
      setJobs(jb);
      setFailedJobs(fl.failedJobs);
      setFailedGens(fl.failedGenerations);
      setErrorEvents(fl.errorEvents);
      setAiCost(cost);
      setModeration(mod);
      setReports(rep);
      setBackups(bk);
      setStatus("ready");
    } catch (err) {
      if (err instanceof ApiError && err.status === 403) {
        setStatus("forbidden");
        setErrorMsg(err.message);
      } else {
        setStatus("error");
        setErrorMsg(err instanceof Error ? err.message : "Failed to load admin console.");
      }
    }
  }, []);

  React.useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleToggleBlock = async (user: AdminUserRow) => {
    const nextBlocked = !user.isBlocked;
    try {
      const updated = await setAdminUserBlocked(
        user._id,
        nextBlocked,
        nextBlocked ? "Suspended from admin panel" : undefined
      );
      setUsers((prev) => prev.map((u) => (u._id === user._id ? { ...u, ...updated } : u)));
      toast.success(nextBlocked ? "User blocked" : "User unblocked", user.email);
    } catch (err) {
      toast.error("Action failed", err instanceof Error ? err.message : undefined);
    }
  };

  const handleModerate = async (
    projectId: string,
    decision: "approved" | "flagged" | "removed"
  ) => {
    try {
      const updated = await moderateProject(projectId, decision);
      setModeration((prev) => prev.map((p) => (p._id === projectId ? { ...p, ...updated } : p)));
      toast.success(`Project marked ${decision}`);
    } catch (err) {
      toast.error("Moderation failed", err instanceof Error ? err.message : undefined);
    }
  };

  const handleReportStatus = async (reportId: string, next: AdminReportRow["status"]) => {
    try {
      const updated = await updateAdminReport(reportId, next);
      setReports((prev) => prev.map((r) => (r._id === reportId ? updated : r)));
      toast.success(`Report marked ${next}`);
    } catch (err) {
      toast.error("Update failed", err instanceof Error ? err.message : undefined);
    }
  };

  const handleResolveError = async (id: string) => {
    try {
      await resolveAdminError(id);
      setErrorEvents((prev) => prev.map((e) => (e._id === id ? { ...e, resolved: true } : e)));
      toast.success("Error marked resolved");
    } catch (err) {
      toast.error("Update failed", err instanceof Error ? err.message : undefined);
    }
  };

  const handleRunBackup = async () => {
    setIsBackingUp(true);
    try {
      const created = await triggerAdminBackup();
      setBackups((prev) => [created, ...prev]);
      toast.success("Backup uploaded to R2", `${formatFileSize(created.sizeBytes)}`);
    } catch (err) {
      toast.error("Backup failed", err instanceof Error ? err.message : undefined);
    } finally {
      setIsBackingUp(false);
    }
  };

  if (status === "loading") {
    return (
      <div className="space-y-5">
        <Skeleton className="h-20 w-full rounded-[20px]" />
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <Skeleton className="h-24 rounded-[16px]" />
          <Skeleton className="h-24 rounded-[16px]" />
          <Skeleton className="h-24 rounded-[16px]" />
          <Skeleton className="h-24 rounded-[16px]" />
        </div>
        <Skeleton className="h-80 w-full rounded-[20px]" />
      </div>
    );
  }

  if (status === "forbidden") {
    return (
      <Card padding="lg" className="mx-auto max-w-lg space-y-4 text-center">
        <Lock className="mx-auto h-10 w-10 text-rc-danger" aria-hidden="true" />
        <h1 className="font-heading text-2xl font-bold text-rc-text">403 — Admin Only</h1>
        <p className="text-sm text-rc-muted">
          {errorMsg || "Your account does not have administrator privileges."} Add your email to{" "}
          <code className="font-mono">ADMIN_EMAILS</code> in{" "}
          <code className="font-mono">server/.env</code> and sign in again.
        </p>
      </Card>
    );
  }

  if (status === "error" || !overview || !aiCost) {
    return (
      <Card padding="lg" className="mx-auto max-w-lg space-y-4 text-center">
        <AlertCircle className="mx-auto h-9 w-9 text-rc-danger" aria-hidden="true" />
        <h1 className="font-heading text-xl font-semibold text-rc-text">Admin load failed</h1>
        <p className="text-sm text-rc-muted">{errorMsg}</p>
        <Button variant="primary" onClick={() => void loadAll()}>
          Retry
        </Button>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#FF7A45]/35 bg-[#FF7A45]/10 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.06em] text-[#FF8866]">
            <ShieldCheck className="h-3 w-3" aria-hidden="true" />
            Role-Protected Admin
          </span>
          <h1 className="mt-1.5 font-heading text-3xl font-bold tracking-[-0.025em] text-rc-text">
            Operations Console
          </h1>
        </div>
        <Button
          size="sm"
          variant="secondary"
          leftIcon={<RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />}
          onClick={() => void loadAll()}
        >
          Refresh
        </Button>
      </div>

      <div className="overflow-x-auto pb-1">
        <Tabs
          items={[
            { id: "overview", label: "Overview", icon: <ShieldCheck className="h-3.5 w-3.5" /> },
            { id: "users", label: `Users (${overview.users.total})`, icon: <Users className="h-3.5 w-3.5" /> },
            { id: "jobs", label: `Jobs (${jobs.length})`, icon: <Workflow className="h-3.5 w-3.5" /> },
            { id: "failures", label: `Failures (${overview.jobs.failed + overview.errors.unresolved})`, icon: <AlertTriangle className="h-3.5 w-3.5" /> },
            { id: "cost", label: "AI Cost", icon: <DollarSign className="h-3.5 w-3.5" /> },
            { id: "moderation", label: `Moderation (${overview.projects.pendingModeration})`, icon: <ShieldAlert className="h-3.5 w-3.5" /> },
            { id: "reports", label: `Reports (${overview.reports.open})`, icon: <Flag className="h-3.5 w-3.5" /> },
            { id: "backups", label: "Backups", icon: <Database className="h-3.5 w-3.5" /> },
          ]}
          value={tab}
          onValueChange={(v) => setTab(v as AdminTab)}
          layoutId="admin-panel-tabs"
          size="sm"
        />
      </div>

      {/* OVERVIEW */}
      {tab === "overview" && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { label: "Total Users", value: overview.users.total, sub: `${overview.users.pro} Pro · ${overview.users.blocked} blocked` },
            { label: "Jobs", value: overview.jobs.active, sub: `${overview.jobs.failed} failed` },
            { label: "AI Spend Today", value: `$${overview.aiCost.todayUsd.toFixed(3)}`, sub: `${overview.aiCost.todayCount} runs · $${overview.aiCost.totalCompletedUsd.toFixed(2)} total` },
            { label: "Open Moderation & Reports", value: overview.projects.pendingModeration + overview.reports.open, sub: `${overview.errors.unresolved} unresolved errors` },
          ].map((stat) => (
            <Card key={stat.label} padding="md" className="space-y-1.5">
              <p className="text-xs text-rc-muted">{stat.label}</p>
              <p className="font-heading text-2xl font-bold tabular-nums text-rc-text">{stat.value}</p>
              <p className="text-[11px] text-rc-muted">{stat.sub}</p>
            </Card>
          ))}
        </div>
      )}

      {/* USERS */}
      {tab === "users" && (
        <Card padding="lg" className="overflow-x-auto">
          <table className="w-full min-w-[700px] text-left text-xs">
            <thead>
              <tr className="border-b border-rc-border text-[11px] uppercase tracking-[0.06em] text-rc-muted">
                <th className="py-2.5 pr-4">User</th>
                <th className="py-2.5 px-3">Role</th>
                <th className="py-2.5 px-3">Plan / Credits</th>
                <th className="py-2.5 px-3">Status</th>
                <th className="py-2.5 pl-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-rc-border">
              {users.map((u) => (
                <tr key={u._id} className="hover:bg-white/[0.02]">
                  <td className="py-3 pr-4">
                    <p className="font-medium text-rc-text">{u.displayName || "—"}</p>
                    <p className="font-mono text-[11px] text-rc-muted">{u.email}</p>
                  </td>
                  <td className="py-3 px-3 uppercase font-mono text-[10px] text-rc-muted">{u.role}</td>
                  <td className="py-3 px-3 font-mono text-rc-text">
                    {u.plan} · {u.creditsBalance} cr
                  </td>
                  <td className="py-3 px-3">
                    <span
                      className={cn(
                        "rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase",
                        u.isBlocked
                          ? "border-rc-danger/35 bg-rc-danger/10 text-rc-danger"
                          : "border-rc-success/35 bg-rc-success/10 text-rc-success"
                      )}
                    >
                      {u.isBlocked ? "blocked" : "active"}
                    </span>
                  </td>
                  <td className="py-3 pl-3 text-right">
                    <Button
                      size="sm"
                      variant={u.isBlocked ? "secondary" : "danger"}
                      leftIcon={u.isBlocked ? <Check className="h-3.5 w-3.5" /> : <Ban className="h-3.5 w-3.5" />}
                      onClick={() => void handleToggleBlock(u)}
                    >
                      {u.isBlocked ? "Unblock" : "Block"}
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}

      {/* JOBS */}
      {tab === "jobs" && (
        <Card padding="lg" className="overflow-x-auto">
          <table className="w-full min-w-[700px] text-left text-xs">
            <thead>
              <tr className="border-b border-rc-border text-[11px] uppercase tracking-[0.06em] text-rc-muted">
                <th className="py-2.5 pr-4">Job / Project</th>
                <th className="py-2.5 px-3">User</th>
                <th className="py-2.5 px-3">Status</th>
                <th className="py-2.5 px-3">Progress</th>
                <th className="py-2.5 pl-3">Message</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-rc-border">
              {jobs.map((j) => (
                <tr key={j._id}>
                  <td className="py-3 pr-4">
                    <p className="font-mono text-[11px] text-rc-text">{j.type}</p>
                    <p className="text-[11px] text-rc-muted">
                      {typeof j.projectId === "object" && j.projectId?.title ? j.projectId.title : j._id}
                    </p>
                  </td>
                  <td className="py-3 px-3 font-mono text-[11px] text-rc-muted">
                    {typeof j.userId === "object" ? j.userId?.email ?? "—" : "—"}
                  </td>
                  <td className="py-3 px-3 uppercase font-mono text-[10px] text-rc-text">{j.status}</td>
                  <td className="py-3 px-3 font-mono tabular-nums text-rc-muted">{j.progress}%</td>
                  <td className="py-3 pl-3 text-rc-muted">{j.errorMessage || j.message}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}

      {/* FAILURES & ERROR MONITORING */}
      {tab === "failures" && (
        <div className="space-y-6">
          <Card padding="lg" className="space-y-3">
            <h2 className="font-heading text-base font-semibold text-rc-text">
              Server &amp; Client Error Events ({errorEvents.length})
            </h2>
            {errorEvents.length === 0 ? (
              <p className="text-xs text-rc-muted">No error events recorded.</p>
            ) : (
              <div className="space-y-2">
                {errorEvents.map((ev) => (
                  <div
                    key={ev._id}
                    className="flex flex-wrap items-start justify-between gap-3 rounded-[12px] border border-rc-border bg-rc-bg/60 p-3 text-xs"
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <p className="font-mono text-[10px] uppercase text-[#FF8866]">
                        {ev.source} · {ev.code ?? ev.level} · {ev.route ?? "—"}
                      </p>
                      <p className="text-rc-text">{ev.message}</p>
                      <p className="font-mono text-[10px] text-rc-muted">
                        {new Date(ev.createdAt).toLocaleString()}
                      </p>
                    </div>
                    {!ev.resolved ? (
                      <Button size="sm" variant="secondary" onClick={() => void handleResolveError(ev._id)}>
                        Resolve
                      </Button>
                    ) : (
                      <span className="text-[10px] font-semibold uppercase text-rc-success">Resolved</span>
                    )}
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card padding="lg" className="space-y-3">
            <h2 className="font-heading text-base font-semibold text-rc-text">
              Failed Jobs ({failedJobs.length}) &amp; Failed/Blocked AI Generations ({failedGens.length})
            </h2>
            <div className="space-y-2 text-xs">
              {failedJobs.map((j) => (
                <div key={j._id} className="rounded-[12px] border border-rc-danger/30 bg-rc-danger/[0.05] p-3">
                  <p className="font-mono text-[10px] text-rc-danger">JOB · {j.type}</p>
                  <p className="text-rc-text">{j.errorMessage || j.message}</p>
                </div>
              ))}
              {failedGens.map((g) => (
                <div key={g._id} className="rounded-[12px] border border-amber-400/30 bg-amber-500/[0.05] p-3">
                  <p className="font-mono text-[10px] text-amber-300">
                    GEN · {g.type} · {g.status}
                  </p>
                  <p className="text-rc-text">{g.safetyReason || g.errorMessage || g.prompt}</p>
                </div>
              ))}
              {failedJobs.length === 0 && failedGens.length === 0 && (
                <p className="text-rc-muted">No failed jobs or generations.</p>
              )}
            </div>
          </Card>
        </div>
      )}

      {/* AI COST */}
      {tab === "cost" && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <Card padding="lg" className="space-y-3">
            <h2 className="font-heading text-base font-semibold text-rc-text">Daily Site Spend Ledger</h2>
            {aiCost.dailySiteLedger.length === 0 ? (
              <p className="text-xs text-rc-muted">No spend recorded yet.</p>
            ) : (
              <div className="space-y-2 text-xs font-mono">
                {aiCost.dailySiteLedger.map((d) => (
                  <div key={d._id} className="flex items-center justify-between rounded-[10px] border border-rc-border bg-rc-bg/60 px-3 py-2">
                    <span className="text-rc-text">{d.dayKey}</span>
                    <span className="text-rc-muted">{d.jobCount} jobs</span>
                    <span className="font-semibold text-[#FF8866]">${d.reservedUsd.toFixed(4)}</span>
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card padding="lg" className="space-y-4">
            <h2 className="font-heading text-base font-semibold text-rc-text">By Model &amp; Top Users</h2>
            <div className="space-y-2 text-xs font-mono">
              {aiCost.byModel.map((m) => (
                <div key={m._id} className="flex items-center justify-between rounded-[10px] border border-rc-border bg-rc-bg/60 px-3 py-2">
                  <span className="text-rc-text">{m._id}</span>
                  <span className="text-rc-muted">{m.count}</span>
                  <span className="font-semibold text-rc-success">${m.totalUsd.toFixed(4)}</span>
                </div>
              ))}
              {aiCost.topUsers.map((u) => (
                <div key={u.userId} className="flex items-center justify-between rounded-[10px] border border-rc-border bg-rc-bg/40 px-3 py-2">
                  <span className="truncate text-rc-text">{u.email}</span>
                  <span className="font-semibold text-[#FF8866]">${u.totalUsd.toFixed(4)}</span>
                </div>
              ))}
            </div>
          </Card>
        </div>
      )}

      {/* MODERATION */}
      {tab === "moderation" && (
        <Card padding="lg" className="overflow-x-auto">
          <table className="w-full min-w-[700px] text-left text-xs">
            <thead>
              <tr className="border-b border-rc-border text-[11px] uppercase tracking-[0.06em] text-rc-muted">
                <th className="py-2.5 pr-4">Project</th>
                <th className="py-2.5 px-3">Uploader</th>
                <th className="py-2.5 px-3">Moderation</th>
                <th className="py-2.5 pl-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-rc-border">
              {moderation.map((p) => (
                <tr key={p._id}>
                  <td className="py-3 pr-4">
                    <p className="font-medium text-rc-text">{p.title}</p>
                    <p className="font-mono text-[10px] text-rc-muted">
                      {p.fileName} · {formatFileSize(p.fileSizeBytes)}
                    </p>
                  </td>
                  <td className="py-3 px-3 font-mono text-[11px] text-rc-muted">
                    {typeof p.userId === "object" ? p.userId?.email ?? "—" : "—"}
                  </td>
                  <td className="py-3 px-3 uppercase font-mono text-[10px] text-rc-text">
                    {p.moderationStatus}
                  </td>
                  <td className="py-3 pl-3 text-right">
                    <div className="inline-flex gap-1.5">
                      <Button size="sm" variant="secondary" onClick={() => void handleModerate(p._id, "approved")}>
                        Approve
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => void handleModerate(p._id, "flagged")}>
                        Flag
                      </Button>
                      <Button size="sm" variant="danger" onClick={() => void handleModerate(p._id, "removed")}>
                        Remove
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}

      {/* ABUSE REPORTS */}
      {tab === "reports" && (
        <Card padding="lg" className="space-y-3">
          {reports.length === 0 ? (
            <p className="text-xs text-rc-muted">No abuse reports or support submissions yet.</p>
          ) : (
            reports.map((r) => (
              <div key={r._id} className="space-y-2 rounded-[14px] border border-rc-border bg-rc-bg/60 p-4 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-heading text-sm font-semibold text-rc-text">{r.subject}</span>
                  <span className="rounded-full border border-white/10 bg-rc-raised px-2 py-0.5 font-mono text-[10px] uppercase text-rc-muted">
                    {r.category} · {r.status}
                  </span>
                </div>
                <p className="text-rc-muted">{r.details}</p>
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-rc-border pt-2">
                  <span className="font-mono text-[10px] text-rc-muted">
                    From: {r.reporterEmail} · Target: {r.targetType} {r.targetId ?? ""}
                  </span>
                  <div className="flex gap-1.5">
                    <Button size="sm" variant="secondary" onClick={() => void handleReportStatus(r._id, "reviewing")}>
                      Reviewing
                    </Button>
                    <Button size="sm" variant="primary" onClick={() => void handleReportStatus(r._id, "resolved")}>
                      Resolve
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => void handleReportStatus(r._id, "dismissed")}>
                      Dismiss
                    </Button>
                  </div>
                </div>
              </div>
            ))
          )}
        </Card>
      )}

      {/* BACKUPS */}
      {tab === "backups" && (
        <Card padding="lg" className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-heading text-base font-semibold text-rc-text">
                Database Snapshots (Cloudflare R2)
              </h2>
              <p className="text-xs text-rc-muted">
                Gzipped JSON snapshots stored under <code className="font-mono">backups/</code>. CLI:{" "}
                <code className="font-mono">npm --prefix server run backup</code>
              </p>
            </div>
            <Button
              size="sm"
              variant="primary"
              isLoading={isBackingUp}
              loadingText="Backing up…"
              leftIcon={<Database className="h-3.5 w-3.5" />}
              onClick={() => void handleRunBackup()}
            >
              Run Backup Now
            </Button>
          </div>

          {backups.length === 0 ? (
            <p className="text-xs text-rc-muted">No backups created yet.</p>
          ) : (
            <div className="space-y-2 text-xs font-mono">
              {backups.map((b) => (
                <div
                  key={b._id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-[10px] border border-rc-border bg-rc-bg/60 px-3 py-2.5"
                >
                  <span className="truncate text-rc-text">{b.r2Key}</span>
                  <span className="text-rc-muted">
                    {b.triggeredBy} · {formatFileSize(b.sizeBytes)} · {b.status}
                  </span>
                </div>
              ))}
            </div>
          )}
        </Card>
      )}
    </div>
  );
}
