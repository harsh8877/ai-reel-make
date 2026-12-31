"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  Check,
  Coins,
  CreditCard,
  ExternalLink,
  FolderOpen,
  HardDrive,
  Palette,
  Receipt,
  RefreshCw,
  Save,
  Search,
  Share2,
  ShieldCheck,
  Sparkles,
  Trash2,
  User as UserIcon,
} from "lucide-react";
import { AppHeader } from "@/components/layout/app-header";
import { AuthGate } from "@/components/auth/auth-gate";
import { BrandKitSection } from "./brand-kit-section";
import { SocialConnectionsSection } from "./social-connections-section";
import { ReferralCard } from "./referral-card";
import {
  Button,
  Card,
  Modal,
  ProgressBar,
  Skeleton,
  Tabs,
  toast,
} from "@/components/ui";
import {
  createBillingOrder,
  deleteProject,
  deleteUserAccount,
  getBillingHistory,
  getBillingPlans,
  getUserProfile,
  listProjects,
  updateUserProfile,
  verifyBillingPayment,
  type ApiBillingOrder,
  type BillingPlansResponse,
  type UserProfileResponse,
} from "@/lib/api";
import { formatDuration, formatFileSize } from "@/lib/format";
import { useAuthStore } from "@/stores/auth-store";
import type { ApiProject } from "@/types/reel";
import { cn } from "@/lib/cn";

type SettingsTab = "profile" | "library" | "brand" | "social" | "plans" | "history";

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => {
      open: () => void;
      on: (event: string, cb: (resp: unknown) => void) => void;
    };
  }
}

function loadRazorpayCheckoutScript(): Promise<void> {
  if (typeof window === "undefined") return Promise.reject(new Error("Browser only"));
  if (window.Razorpay) return Promise.resolve();

  return new Promise((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(
      'script[src="https://checkout.razorpay.com/v1/checkout.js"]'
    );
    if (existing) {
      existing.addEventListener("load", () => resolve(), { once: true });
      existing.addEventListener("error", () => reject(new Error("Failed to load Razorpay")), {
        once: true,
      });
      return;
    }

    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error("Could not load Razorpay Checkout script."));
    document.head.appendChild(script);
  });
}

function formatMoney(amountPaise: number, currency: string): string {
  const value = amountPaise / 100;
  try {
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: currency || "INR",
      maximumFractionDigits: value % 1 === 0 ? 0 : 2,
    }).format(value);
  } catch {
    return `${currency} ${value.toFixed(2)}`;
  }
}

const ORDER_STATUS_BADGE: Record<ApiBillingOrder["status"], string> = {
  paid: "border-rc-success/35 bg-rc-success/10 text-rc-success",
  created: "border-amber-400/35 bg-amber-500/10 text-amber-200",
  failed: "border-rc-danger/35 bg-rc-danger/10 text-rc-danger",
  refunded: "border-white/15 bg-white/10 text-rc-muted",
};

export function SettingsPageClient() {
  return (
    <div className="min-h-screen bg-rc-bg text-rc-text">
      <AppHeader />
      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8 lg:py-12">
        <AuthGate
          title="Sign in to manage your account"
          description="View your profile, project library, real storage usage, credits, Razorpay test-mode billing, and data deletion controls."
        >
          <SettingsWorkspace />
        </AuthGate>
      </main>
    </div>
  );
}

function SettingsWorkspace() {
  const router = useRouter();
  const signOutUser = useAuthStore((s) => s.signOutUser);

  const [tab, setTab] = React.useState<SettingsTab>("profile");
  React.useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const t = params.get("tab");
    if (t === "social" || t === "brand" || t === "library" || t === "plans" || t === "history") {
      setTab(t);
    }
    const connected = params.get("connected");
    const oauthErr = params.get("error");
    if (connected) {
      toast.success(
        "Social account connected",
        `${connected === "instagram_reels" ? "Instagram Reels" : "YouTube Shorts"} is ready for auto-publishing.`
      );
    } else if (oauthErr) {
      toast.error("OAuth connection failed", oauthErr.replace(/_/g, " "));
    }
  }, []);
  const [loadState, setLoadState] = React.useState<"loading" | "ready" | "error">("loading");
  const [loadError, setLoadError] = React.useState("");

  const [profileData, setProfileData] = React.useState<UserProfileResponse | null>(null);
  const [projects, setProjects] = React.useState<ApiProject[]>([]);
  const [plansData, setPlansData] = React.useState<BillingPlansResponse | null>(null);
  const [history, setHistory] = React.useState<ApiBillingOrder[]>([]);

  // Profile form
  const [displayName, setDisplayName] = React.useState("");
  const [isSavingProfile, setIsSavingProfile] = React.useState(false);

  // Library search & delete
  const [projectSearch, setProjectSearch] = React.useState("");
  const [deleteProjectTarget, setDeleteProjectTarget] = React.useState<ApiProject | null>(null);
  const [isDeletingProject, setIsDeletingProject] = React.useState(false);

  // Razorpay checkout
  const [isUpgrading, setIsUpgrading] = React.useState(false);

  // Delete account modal
  const [deleteAccountOpen, setDeleteAccountOpen] = React.useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = React.useState("");
  const [isDeletingAccount, setIsDeletingAccount] = React.useState(false);

  const loadAll = React.useCallback(async () => {
    setLoadState("loading");
    setLoadError("");
    try {
      const [me, projList, plans, orders] = await Promise.all([
        getUserProfile(),
        listProjects(),
        getBillingPlans(),
        getBillingHistory(),
      ]);
      setProfileData(me);
      setDisplayName(me.profile.displayName);
      setProjects(projList);
      setPlansData(plans);
      setHistory(orders);
      setLoadState("ready");
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Failed to load account settings.");
      setLoadState("error");
    }
  }, []);

  React.useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = displayName.trim();
    if (!trimmed) {
      toast.error("Display name cannot be empty");
      return;
    }
    setIsSavingProfile(true);
    try {
      const updated = await updateUserProfile(trimmed);
      setProfileData((prev) =>
        prev
          ? { ...prev, profile: { ...prev.profile, displayName: updated.displayName } }
          : prev
      );
      toast.success("Profile updated");
    } catch (err) {
      toast.error("Update failed", err instanceof Error ? err.message : undefined);
    } finally {
      setIsSavingProfile(false);
    }
  };

  const handleDeleteProject = async () => {
    if (!deleteProjectTarget) return;
    setIsDeletingProject(true);
    try {
      await deleteProject(deleteProjectTarget._id);
      setProjects((prev) => prev.filter((p) => p._id !== deleteProjectTarget._id));
      toast.success("Project deleted");
      setDeleteProjectTarget(null);
      void getUserProfile().then(setProfileData).catch(() => undefined);
    } catch (err) {
      toast.error("Delete failed", err instanceof Error ? err.message : undefined);
    } finally {
      setIsDeletingProject(false);
    }
  };

  const handleUpgradeToPro = async () => {
    if (!profileData || !plansData?.razorpay.configured) return;
    setIsUpgrading(true);
    try {
      await loadRazorpayCheckoutScript();
      const idempotencyKey = `pro_${profileData.profile.id}_${Date.now()}`;
      const orderRes = await createBillingOrder(idempotencyKey);

      if (!window.Razorpay || !orderRes.razorpay.keyId) {
        throw new Error("Razorpay Checkout failed to initialize.");
      }

      const rzp = new window.Razorpay({
        key: orderRes.razorpay.keyId,
        amount: orderRes.razorpay.amount,
        currency: orderRes.razorpay.currency,
        name: orderRes.razorpay.name,
        description: orderRes.razorpay.description,
        order_id: orderRes.razorpay.orderId,
        prefill: {
          name: profileData.profile.displayName,
          email: profileData.profile.email,
        },
        theme: {
          color: "#FF5A5F",
        },
        handler: (response: {
          razorpay_order_id: string;
          razorpay_payment_id: string;
          razorpay_signature: string;
        }) => {
          void verifyBillingPayment(response)
            .then((verified) => {
              if (verified.verified) {
                toast.success(
                  verified.newlyActivated ? "Upgraded to Pro!" : "Payment already verified",
                  `Credits balance: ${verified.account.creditsBalance}`
                );
                void loadAll();
              }
            })
            .catch((err) => {
              toast.error(
                "Payment verification failed",
                err instanceof Error ? err.message : undefined
              );
            })
            .finally(() => {
              setIsUpgrading(false);
            });
        },
        modal: {
          ondismiss: () => {
            setIsUpgrading(false);
            void getBillingHistory().then(setHistory).catch(() => undefined);
          },
        },
      });

      rzp.on("payment.failed", (resp: unknown) => {
        const message =
          (resp as { error?: { description?: string } })?.error?.description ??
          "Payment was declined.";
        toast.error("Payment failed", message);
        setIsUpgrading(false);
        void getBillingHistory().then(setHistory).catch(() => undefined);
      });

      rzp.open();
    } catch (err) {
      toast.error("Checkout failed", err instanceof Error ? err.message : undefined);
      setIsUpgrading(false);
    }
  };

  const handleDeleteAccount = async () => {
    if (deleteConfirmText !== "DELETE") return;
    setIsDeletingAccount(true);
    try {
      const result = await deleteUserAccount();
      toast.success(
        "Account deleted",
        `Removed ${result.deletedFilesCount} stored media file(s) and all records.`
      );
      await signOutUser().catch(() => undefined);
      router.push("/");
    } catch (err) {
      toast.error("Account deletion failed", err instanceof Error ? err.message : undefined);
      setIsDeletingAccount(false);
    }
  };

  if (loadState === "loading") {
    return (
      <div className="space-y-6">
        <Skeleton className="h-24 w-full rounded-rc-lg" />
        <Skeleton className="h-12 w-full max-w-xl rounded-[14px]" />
        <Skeleton className="h-72 w-full rounded-rc-lg" />
      </div>
    );
  }

  if (loadState === "error" || !profileData || !plansData) {
    return (
      <Card padding="lg" className="mx-auto max-w-lg space-y-4 text-center">
        <AlertCircle className="mx-auto h-9 w-9 text-rc-danger" aria-hidden="true" />
        <h1 className="font-heading text-xl font-semibold text-rc-text">
          Could not load account
        </h1>
        <p className="text-sm text-rc-muted">{loadError}</p>
        <div className="pt-2">
          <Button
            variant="primary"
            leftIcon={<RefreshCw className="h-4 w-4" aria-hidden="true" />}
            onClick={() => void loadAll()}
          >
            Retry
          </Button>
        </div>
      </Card>
    );
  }

  const { profile, storage, creditCosts } = profileData;
  const filteredProjects = projects.filter((p) => {
    const q = projectSearch.trim().toLowerCase();
    if (!q) return true;
    return p.title.toLowerCase().includes(q) || p.fileName.toLowerCase().includes(q);
  });

  return (
    <div className="space-y-8">
      {/* Top summary header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="font-heading text-3xl font-bold tracking-[-0.025em] text-rc-text sm:text-4xl">
              Account &amp; Billing
            </h1>
            <span
              className={cn(
                "rounded-full border px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-[0.06em]",
                profile.plan === "pro"
                  ? "border-rc-accent-start/45 bg-rc-gradient text-white"
                  : "border-white/15 bg-rc-raised text-rc-muted"
              )}
            >
              {profile.planName} Plan
            </span>
          </div>
          <p className="text-sm text-rc-muted">
            {profile.email} · {profile.creditsBalance} credits available ·{" "}
            {formatFileSize(storage.totalBytes)} / {formatFileSize(storage.limitBytes)} used
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {profile.role === "admin" && (
            <Link href="/admin">
              <Button
                size="sm"
                variant="secondary"
                leftIcon={<ShieldCheck className="h-3.5 w-3.5 text-rc-accent-start" aria-hidden="true" />}
              >
                Admin Panel
              </Button>
            </Link>
          )}
          <Button
            size="sm"
            variant="secondary"
            leftIcon={<RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />}
            onClick={() => void loadAll()}
          >
            Refresh
          </Button>
        </div>
      </div>

      {/* Tabs */}
      <div className="overflow-x-auto pb-1">
        <Tabs
          items={[
            {
              id: "profile",
              label: "Profile & Storage",
              icon: <UserIcon className="h-3.5 w-3.5" aria-hidden="true" />,
            },
            {
              id: "library",
              label: `Projects (${projects.length})`,
              icon: <FolderOpen className="h-3.5 w-3.5" aria-hidden="true" />,
            },
            {
              id: "brand",
              label: "Brand Kit",
              icon: <Palette className="h-3.5 w-3.5" aria-hidden="true" />,
            },
            {
              id: "social",
              label: "Social",
              icon: <Share2 className="h-3.5 w-3.5" aria-hidden="true" />,
            },
            {
              id: "plans",
              label: "Plans & Credits",
              icon: <CreditCard className="h-3.5 w-3.5" aria-hidden="true" />,
            },
            {
              id: "history",
              label: `Billing History (${history.length})`,
              icon: <Receipt className="h-3.5 w-3.5" aria-hidden="true" />,
            },
          ]}
          value={tab}
          onValueChange={(v) => setTab(v as SettingsTab)}
          layoutId="settings-main-tabs"
        />
      </div>

      {/* TAB 1: PROFILE & STORAGE */}
      {tab === "profile" && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {/* Profile Card */}
          <Card padding="lg" className="space-y-5">
            <div className="flex items-center gap-2.5">
              <UserIcon className="h-4 w-4 text-rc-accent-start" aria-hidden="true" />
              <h2 className="font-heading text-lg font-semibold text-rc-text">Profile</h2>
            </div>

            <form onSubmit={(e) => void handleSaveProfile(e)} className="space-y-4">
              <div className="space-y-1.5">
                <label htmlFor="profile-name" className="text-xs font-medium text-rc-muted">
                  Display name
                </label>
                <input
                  id="profile-name"
                  type="text"
                  maxLength={80}
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="h-10 w-full rounded-rc-md border border-rc-border bg-rc-bg/80 px-3 text-sm text-rc-text rc-focus-ring"
                />
              </div>

              <div className="space-y-1.5">
                <span className="text-xs font-medium text-rc-muted">Email</span>
                <p className="rounded-rc-md border border-rc-border bg-rc-bg/50 px-3 py-2.5 text-sm text-rc-muted">
                  {profile.email}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="rounded-rc-md border border-rc-border bg-rc-bg/50 p-3">
                  <p className="text-rc-muted">Member since</p>
                  <p className="mt-1 font-medium text-rc-text">
                    {new Date(profile.createdAt).toLocaleDateString()}
                  </p>
                </div>
                <div className="rounded-rc-md border border-rc-border bg-rc-bg/50 p-3">
                  <p className="text-rc-muted">Credits reset</p>
                  <p className="mt-1 font-medium text-rc-text">
                    {new Date(profile.creditsResetAt).toLocaleDateString()}
                  </p>
                </div>
              </div>

              <Button
                type="submit"
                variant="primary"
                isLoading={isSavingProfile}
                leftIcon={<Save className="h-4 w-4" aria-hidden="true" />}
              >
                Save Profile
              </Button>
            </form>
          </Card>

          {/* Storage Usage Card */}
          <Card padding="lg" className="space-y-5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <HardDrive className="h-4 w-4 text-rc-accent-start" aria-hidden="true" />
                <h2 className="font-heading text-lg font-semibold text-rc-text">
                  Storage Usage
                </h2>
              </div>
              <span className="font-mono text-xs tabular-nums text-rc-muted">
                {storage.percentUsed}%
              </span>
            </div>

            <ProgressBar
              value={storage.percentUsed}
              variant={storage.percentUsed >= 90 ? "warning" : "accent"}
              label={`${formatFileSize(storage.totalBytes)} of ${formatFileSize(
                storage.limitBytes
              )} used`}
              showValue
            />

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              <div className="rounded-rc-md border border-rc-border bg-rc-bg/60 p-3">
                <p className="text-[11px] text-rc-muted">Projects &amp; Source</p>
                <p className="mt-1 font-mono text-sm font-semibold text-rc-text">
                  {formatFileSize(storage.projectsBytes)}
                </p>
                <p className="text-[10px] text-rc-muted">
                  {storage.projectCount} projects · {storage.clipCount} clips
                </p>
              </div>
              <div className="rounded-rc-md border border-rc-border bg-rc-bg/60 p-3">
                <p className="text-[11px] text-rc-muted">Editor Assets</p>
                <p className="mt-1 font-mono text-sm font-semibold text-rc-text">
                  {formatFileSize(storage.assetsBytes)}
                </p>
                <p className="text-[10px] text-rc-muted">{storage.assetCount} files</p>
              </div>
              <div className="rounded-rc-md border border-rc-border bg-rc-bg/60 p-3">
                <p className="text-[11px] text-rc-muted">AI Library (7d)</p>
                <p className="mt-1 font-mono text-sm font-semibold text-rc-text">
                  {formatFileSize(storage.generationsBytes)}
                </p>
                <p className="text-[10px] text-rc-muted">
                  {storage.generationCount} items
                </p>
              </div>
            </div>

            <p className="text-[11px] leading-relaxed text-rc-muted">
              Storage totals are aggregated live from your MongoDB project, asset, and 7-day
              generation records.
            </p>
          </Card>

          {/* Danger Zone: Delete Account & Data */}
          <Card
            padding="lg"
            className="space-y-4 border-rc-danger/30 bg-rc-danger/[0.04] lg:col-span-2"
          >
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="space-y-1">
                <h2 className="font-heading text-lg font-semibold text-rc-danger">
                  Delete Account &amp; Data
                </h2>
                <p className="max-w-2xl text-xs leading-relaxed text-rc-muted">
                  Permanently deletes your Firebase account, profile, projects, clips, uploaded
                  assets, AI generations, billing history, and every stored object in Cloudflare
                  R2. This cannot be undone.
                </p>
              </div>
              <Button
                variant="danger"
                leftIcon={<Trash2 className="h-4 w-4" aria-hidden="true" />}
                onClick={() => {
                  setDeleteConfirmText("");
                  setDeleteAccountOpen(true);
                }}
              >
                Delete Account
              </Button>
            </div>
          </Card>
        </div>
      )}

      {/* TAB 2: PROJECT LIBRARY */}
      {tab === "library" && (
        <Card padding="lg" className="space-y-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <h2 className="font-heading text-lg font-semibold text-rc-text">
              Project Library ({filteredProjects.length})
            </h2>
            <div className="relative w-full sm:w-72">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-rc-muted"
                aria-hidden="true"
              />
              <input
                type="search"
                value={projectSearch}
                onChange={(e) => setProjectSearch(e.target.value)}
                placeholder="Search projects…"
                className="h-9 w-full rounded-rc-md border border-rc-border bg-rc-bg/80 pl-9 pr-3 text-xs text-rc-text placeholder:text-rc-muted/60 rc-focus-ring"
              />
            </div>
          </div>

          {filteredProjects.length === 0 ? (
            <div className="rounded-[14px] border border-rc-border bg-rc-bg/40 p-8 text-center">
              <FolderOpen className="mx-auto mb-2 h-7 w-7 text-rc-muted" aria-hidden="true" />
              <p className="text-sm font-medium text-rc-text">No projects found</p>
              <Link href="/upload" className="mt-3 inline-flex">
                <Button size="sm" variant="primary">
                  Upload a video
                </Button>
              </Link>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-160 text-left text-xs">
                <thead>
                  <tr className="border-b border-rc-border text-[11px] uppercase tracking-[0.06em] text-rc-muted">
                    <th className="py-2.5 pr-4 font-medium">Project</th>
                    <th className="py-2.5 px-3 font-medium">Status</th>
                    <th className="py-2.5 px-3 font-medium">Duration</th>
                    <th className="py-2.5 px-3 font-medium">Size</th>
                    <th className="py-2.5 px-3 font-medium">Clips</th>
                    <th className="py-2.5 pl-3 text-right font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-rc-border">
                  {filteredProjects.map((proj) => (
                    <tr key={proj._id} className="hover:bg-white/2">
                      <td className="py-3 pr-4">
                        <p className="font-medium text-rc-text">{proj.title}</p>
                        <p className="truncate font-mono text-[10px] text-rc-muted">
                          {proj.fileName}
                        </p>
                      </td>
                      <td className="py-3 px-3 capitalize text-rc-muted">
                        {proj.status.replace(/_/g, " ")}
                      </td>
                      <td className="py-3 px-3 font-mono tabular-nums text-rc-muted">
                        {proj.durationSec ? formatDuration(proj.durationSec) : "—"}
                      </td>
                      <td className="py-3 px-3 font-mono tabular-nums text-rc-muted">
                        {formatFileSize(proj.fileSizeBytes)}
                      </td>
                      <td className="py-3 px-3 font-mono tabular-nums text-rc-text">
                        {proj.reelsCount ?? 0}
                      </td>
                      <td className="py-3 pl-3 text-right">
                        <div className="inline-flex items-center gap-2">
                          <Link href={`/projects/${proj._id}`}>
                            <Button
                              size="sm"
                              variant="secondary"
                              rightIcon={<ExternalLink className="h-3 w-3" aria-hidden="true" />}
                            >
                              Open
                            </Button>
                          </Link>
                          <Button
                            size="sm"
                            variant="danger"
                            aria-label={`Delete ${proj.title}`}
                            onClick={() => setDeleteProjectTarget(proj)}
                            className="w-8 px-0"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      {/* TAB 3: PLANS & CREDITS */}
      {tab === "plans" && (
        <div className="space-y-6">
          {/* Credit summary */}
          <Card padding="md" className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-rc-md bg-rc-accent-start/15 text-rc-accent-start">
                <Coins className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <p className="font-heading text-lg font-bold tabular-nums text-rc-text">
                  {profile.creditsBalance} credits remaining
                </p>
                <p className="text-xs text-rc-muted">
                  Costs: Upload {creditCosts.uploadProject} · Export {creditCosts.exportClip} ·
                  AI Image {creditCosts.generateImage} · AI Video {creditCosts.generateVideo}
                </p>
              </div>
            </div>

            {plansData.razorpay.testMode && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/35 bg-amber-500/10 px-3 py-1 text-[11px] font-semibold text-amber-200">
                <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                Razorpay Test Mode
              </span>
            )}
          </Card>

          {!plansData.razorpay.configured && (
            <div className="flex items-start gap-3 rounded-2xl border border-amber-400/30 bg-amber-500/10 p-4 text-xs text-amber-200">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <p>
                Razorpay test keys (<code className="font-mono">RAZORPAY_KEY_ID</code>,{" "}
                <code className="font-mono">RAZORPAY_KEY_SECRET</code>,{" "}
                <code className="font-mono">RAZORPAY_WEBHOOK_SECRET</code>) are not configured
                in <code className="font-mono">server/.env</code>. Checkout is disabled until
                set.
              </p>
            </div>
          )}

          {/* Plan Cards */}
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            {plansData.plans.map((plan) => {
              const isCurrent = profile.plan === plan.id;
              const isPro = plan.id === "pro";

              return (
                <Card
                  key={plan.id}
                  padding="lg"
                  className={cn(
                    "flex flex-col justify-between gap-6",
                    isPro && "border-rc-accent-start/45 shadow-rc-glow"
                  )}
                >
                  <div className="space-y-4">
                    <div className="flex items-center justify-between">
                      <h3 className="font-heading text-xl font-bold text-rc-text">
                        {plan.name}
                      </h3>
                      {isCurrent && (
                        <span className="rounded-full border border-rc-success/35 bg-rc-success/10 px-2.5 py-0.5 text-[11px] font-semibold text-rc-success">
                          Active
                        </span>
                      )}
                    </div>

                    <div className="flex items-baseline gap-1.5">
                      <span className="font-heading text-3xl font-bold text-rc-text">
                        {plan.pricePaise === 0
                          ? "Free"
                          : formatMoney(plan.pricePaise, plan.currency)}
                      </span>
                      {plan.pricePaise > 0 && (
                        <span className="text-xs text-rc-muted">
                          / {plan.billingCycleDays} days
                        </span>
                      )}
                    </div>

                    <ul className="space-y-2.5 text-sm text-rc-muted">
                      {plan.features.map((feat) => (
                        <li key={feat} className="flex items-start gap-2">
                          <Check
                            className="mt-0.5 h-4 w-4 shrink-0 text-rc-success"
                            aria-hidden="true"
                          />
                          <span>{feat}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  {isPro ? (
                    <Button
                      variant="primary"
                      fullWidth
                      disabled={!plansData.razorpay.configured}
                      isLoading={isUpgrading}
                      loadingText="Opening Razorpay…"
                      leftIcon={<Sparkles className="h-4 w-4" aria-hidden="true" />}
                      onClick={() => void handleUpgradeToPro()}
                    >
                      {isCurrent ? "Renew / Add 300 Credits" : "Upgrade to Pro"}
                    </Button>
                  ) : (
                    <Button variant="secondary" fullWidth disabled>
                      {isCurrent ? "Current Plan" : "Default Plan"}
                    </Button>
                  )}
                </Card>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB: BRAND KIT */}
      {tab === "brand" && (
        <BrandKitSection plan={profile?.plan === "pro" ? "pro" : "free"} />
      )}

      {/* TAB: CONNECTED SOCIAL ACCOUNTS */}
      {tab === "social" && <SocialConnectionsSection />}

      {/* REFERRAL BONUS CARD ON PLANS TAB */}
      {tab === "plans" && (
        <ReferralCard onCreditsUpdated={() => void loadAll()} />
      )}

      {/* TAB 4: BILLING HISTORY */}
      {tab === "history" && (
        <Card padding="lg" className="space-y-4">
          <h2 className="font-heading text-lg font-semibold text-rc-text">
            Billing History
          </h2>

          {history.length === 0 ? (
            <div className="rounded-[14px] border border-rc-border bg-rc-bg/40 p-8 text-center">
              <Receipt className="mx-auto mb-2 h-7 w-7 text-rc-muted" aria-hidden="true" />
              <p className="text-sm font-medium text-rc-text">No invoices yet</p>
              <p className="mt-1 text-xs text-rc-muted">
                Razorpay orders and verified payments appear here automatically.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-170 text-left text-xs">
                <thead>
                  <tr className="border-b border-rc-border text-[11px] uppercase tracking-[0.06em] text-rc-muted">
                    <th className="py-2.5 pr-4 font-medium">Order / Payment ID</th>
                    <th className="py-2.5 px-3 font-medium">Amount</th>
                    <th className="py-2.5 px-3 font-medium">Credits</th>
                    <th className="py-2.5 px-3 font-medium">Status</th>
                    <th className="py-2.5 px-3 font-medium">Verified via</th>
                    <th className="py-2.5 pl-3 text-right font-medium">Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-rc-border">
                  {history.map((order) => (
                    <tr key={order._id} className="hover:bg-white/2">
                      <td className="py-3 pr-4 font-mono text-[11px]">
                        <p className="text-rc-text">{order.razorpayOrderId}</p>
                        {order.razorpayPaymentId && (
                          <p className="text-rc-muted">{order.razorpayPaymentId}</p>
                        )}
                      </td>
                      <td className="py-3 px-3 font-mono tabular-nums text-rc-text">
                        {formatMoney(order.amount, order.currency)}
                      </td>
                      <td className="py-3 px-3 font-mono tabular-nums text-rc-text">
                        +{order.creditsGranted}
                      </td>
                      <td className="py-3 px-3">
                        <span
                          className={cn(
                            "rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase",
                            ORDER_STATUS_BADGE[order.status]
                          )}
                        >
                          {order.status}
                        </span>
                      </td>
                      <td className="py-3 px-3 capitalize text-rc-muted">
                        {order.verifiedBy ?? "—"}
                      </td>
                      <td className="py-3 pl-3 text-right font-mono text-[11px] text-rc-muted">
                        {new Date(order.paidAt ?? order.createdAt).toLocaleDateString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      {/* Delete Project Modal */}
      <Modal
        open={deleteProjectTarget !== null}
        onClose={() => {
          if (!isDeletingProject) setDeleteProjectTarget(null);
        }}
        title="Delete project?"
        description="Deletes this project, its clips, and associated R2 files."
        footer={
          <>
            <Button
              variant="ghost"
              disabled={isDeletingProject}
              onClick={() => setDeleteProjectTarget(null)}
            >
              Cancel
            </Button>
            <Button
              variant="danger"
              isLoading={isDeletingProject}
              onClick={() => void handleDeleteProject()}
            >
              Delete Project
            </Button>
          </>
        }
      >
        <p className="text-xs text-rc-muted">{deleteProjectTarget?.title}</p>
      </Modal>

      {/* Delete Account Modal */}
      <Modal
        open={deleteAccountOpen}
        onClose={() => {
          if (!isDeletingAccount) setDeleteAccountOpen(false);
        }}
        title="Permanently delete account?"
        description="All projects, clips, exports, assets, AI generations, billing history, and your Firebase login will be erased immediately."
        footer={
          <>
            <Button
              variant="ghost"
              disabled={isDeletingAccount}
              onClick={() => setDeleteAccountOpen(false)}
            >
              Cancel
            </Button>
            <Button
              variant="danger"
              disabled={deleteConfirmText !== "DELETE"}
              isLoading={isDeletingAccount}
              loadingText="Deleting…"
              onClick={() => void handleDeleteAccount()}
            >
              Delete Everything
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <p className="text-xs text-rc-muted">
            Type <span className="font-mono font-semibold text-rc-text">DELETE</span> below to
            confirm permanent deletion.
          </p>
          <input
            type="text"
            value={deleteConfirmText}
            onChange={(e) => setDeleteConfirmText(e.target.value)}
            placeholder="DELETE"
            className="h-10 w-full rounded-rc-md border border-rc-danger/40 bg-rc-bg px-3 font-mono text-sm text-rc-text rc-focus-ring"
          />
        </div>
      </Modal>
    </div>
  );
}
