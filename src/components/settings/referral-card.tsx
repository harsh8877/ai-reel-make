"use client";

import * as React from "react";
import { Check, Copy, Gift, Loader2 } from "lucide-react";
import { Button, Card, toast } from "@/components/ui";
import {
  applyReferralCode,
  getReferralInfo,
  type ApiReferralInfo,
} from "@/lib/api";

interface ReferralCardProps {
  onCreditsUpdated?: () => void;
}

export function ReferralCard({ onCreditsUpdated }: ReferralCardProps) {
  const [info, setInfo] = React.useState<ApiReferralInfo | null>(null);
  const [copied, setCopied] = React.useState(false);
  const [redeemCode, setRedeemCode] = React.useState("");
  const [redeeming, setRedeeming] = React.useState(false);

  const load = React.useCallback(async () => {
    try {
      const res = await getReferralInfo();
      setInfo(res);
    } catch {
      // ignore
    }
  }, []);

  React.useEffect(() => {
    void load();
  }, [load]);

  const handleCopyInvite = async () => {
    if (!info) return;
    const url = `${window.location.origin}${info.invitePath}`;
    await navigator.clipboard?.writeText(url);
    setCopied(true);
    toast.success("Invite link copied", "Both of you get +20 bonus credits!");
    setTimeout(() => setCopied(false), 2000);
  };

  const handleRedeem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!redeemCode.trim()) return;
    setRedeeming(true);
    try {
      const res = await applyReferralCode(redeemCode.trim());
      toast.success(
        `+${res.bonusCredits} bonus credits added!`,
        `New balance: ${res.newBalance} credits.`
      );
      setRedeemCode("");
      await load();
      onCreditsUpdated?.();
    } catch (err) {
      toast.error(
        "Could not apply code",
        err instanceof Error ? err.message : undefined
      );
    } finally {
      setRedeeming(false);
    }
  };

  if (!info) return null;

  return (
    <Card padding="lg" className="space-y-4 border-rc-accent-start/30 bg-rc-accent-start/6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="flex items-center gap-2 font-heading text-base font-semibold text-rc-text">
            <Gift className="h-4.5 w-4.5 text-rc-accent-start" aria-hidden="true" />
            Invite a Creator · Get +{info.bonusPerReferral} Credits Each
          </h3>
          <p className="mt-0.5 text-xs text-rc-muted">
            Share your personal invite link. When a creator redeems it, you both receive {info.bonusPerReferral} bonus credits instantly.
          </p>
        </div>
        <div className="rounded-full border border-rc-accent-start/40 bg-rc-bg/80 px-3 py-1 font-mono text-xs font-bold text-[#FF9566]">
          {info.referralCount} invited · +{info.creditsEarned} cr
        </div>
      </div>

      <div className="flex flex-col gap-2 sm:flex-row">
        <div className="flex h-10 flex-1 items-center justify-between rounded-rc-md border border-rc-border bg-rc-bg px-3 font-mono text-sm text-rc-text">
          <span>{info.referralCode}</span>
          <span className="truncate pl-2 text-[11px] text-rc-muted">
            {info.invitePath}
          </span>
        </div>
        <Button
          variant="primary"
          leftIcon={
            copied ? (
              <Check className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Copy className="h-4 w-4" aria-hidden="true" />
            )
          }
          onClick={() => void handleCopyInvite()}
        >
          {copied ? "Copied!" : "Copy Invite Link"}
        </Button>
      </div>

      {!info.alreadyClaimed && (
        <form onSubmit={handleRedeem} className="flex flex-col gap-2 border-t border-rc-border/70 pt-3 sm:flex-row sm:items-center">
          <input
            type="text"
            value={redeemCode}
            onChange={(e) => setRedeemCode(e.target.value.toUpperCase())}
            placeholder="Have a friend's code? (e.g. RC1A2B3C)"
            className="h-9 flex-1 rounded-rc-md border border-rc-border bg-rc-bg px-3 font-mono text-xs uppercase text-rc-text outline-none focus:border-rc-accent-start"
          />
          <Button
            type="submit"
            size="sm"
            variant="secondary"
            disabled={redeeming || !redeemCode.trim()}
            leftIcon={
              redeeming ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : undefined
            }
          >
            Redeem +20 Credits
          </Button>
        </form>
      )}
    </Card>
  );
}
