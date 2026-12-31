"use client";

import * as React from "react";
import { CheckCircle2, ExternalLink, Loader2, Share2, Unlink } from "lucide-react";
import { Button, Card, toast } from "@/components/ui";
import {
  disconnectSocialPlatform,
  listSocialConnections,
  startSocialOAuth,
  type ApiSocialConnection,
  type SocialPlatform,
} from "@/lib/api";

const PLATFORMS: Array<{
  id: SocialPlatform;
  name: string;
  description: string;
  envHint: string;
}> = [
  {
    id: "instagram_reels",
    name: "Instagram Reels",
    description: "Connect your Meta / Instagram Business account for automatic Reels publishing via BullMQ worker.",
    envHint: "META_APP_ID / META_APP_SECRET",
  },
  {
    id: "youtube_shorts",
    name: "YouTube Shorts",
    description: "Connect your Google / YouTube channel to auto-publish scheduled Shorts directly from ReelCraft.",
    envHint: "GOOGLE_OAUTH_CLIENT_ID / GOOGLE_OAUTH_CLIENT_SECRET",
  },
];

export function SocialConnectionsSection() {
  const [connections, setConnections] = React.useState<ApiSocialConnection[]>([]);
  const [oauthConfigured, setOauthConfigured] = React.useState({
    instagram_reels: false,
    youtube_shorts: false,
  });
  const [loading, setLoading] = React.useState(true);
  const [busyPlatform, setBusyPlatform] = React.useState<SocialPlatform | null>(null);

  const load = React.useCallback(async () => {
    setLoading(true);
    try {
      const res = await listSocialConnections();
      setConnections(res.connections);
      setOauthConfigured(res.oauthConfigured);
    } catch (err) {
      toast.error(
        "Could not load connected accounts",
        err instanceof Error ? err.message : undefined
      );
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void load();
  }, [load]);

  const handleConnect = async (platform: SocialPlatform) => {
    setBusyPlatform(platform);
    try {
      const res = await startSocialOAuth(platform);
      window.location.href = res.authUrl;
    } catch (err) {
      toast.error(
        "OAuth not ready",
        err instanceof Error ? err.message : undefined
      );
      setBusyPlatform(null);
    }
  };

  const handleDisconnect = async (platform: SocialPlatform) => {
    setBusyPlatform(platform);
    try {
      await disconnectSocialPlatform(platform);
      setConnections((prev) => prev.filter((c) => c.platform !== platform));
      toast.success("Account disconnected");
    } catch (err) {
      toast.error(
        "Disconnect failed",
        err instanceof Error ? err.message : undefined
      );
    } finally {
      setBusyPlatform(null);
    }
  };

  return (
    <Card padding="lg" className="space-y-5">
      <div>
        <h2 className="flex items-center gap-2 font-heading text-lg font-semibold text-rc-text">
          <Share2 className="h-4.5 w-4.5 text-rc-accent-start" aria-hidden="true" />
          Connected Social Accounts
        </h2>
        <p className="mt-1 text-xs text-rc-muted">
          Connect your own Instagram Reels &amp; YouTube Shorts accounts using OAuth. Tokens are encrypted with AES-256-GCM at rest and used automatically by the 60s BullMQ auto-publisher worker.
        </p>
      </div>

      {loading ? (
        <div className="flex items-center gap-2 py-4 text-xs text-rc-muted">
          <Loader2 className="h-4 w-4 animate-spin text-rc-accent-start" aria-hidden="true" />
          Loading connections…
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {PLATFORMS.map((p) => {
            const conn = connections.find((c) => c.platform === p.id);
            const configured = oauthConfigured[p.id];
            const busy = busyPlatform === p.id;

            return (
              <div
                key={p.id}
                className="flex flex-col justify-between gap-4 rounded-rc-md border border-rc-border bg-rc-bg/70 p-4"
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-heading text-sm font-semibold text-rc-text">
                      {p.name}
                    </h3>
                    {conn ? (
                      <span className="inline-flex items-center gap-1 rounded-full border border-rc-success/35 bg-rc-success/10 px-2 py-0.5 text-[10px] font-semibold text-rc-success">
                        <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                        Connected
                      </span>
                    ) : (
                      <span className="rounded-full border border-rc-border bg-rc-surface px-2 py-0.5 text-[10px] font-medium text-rc-muted">
                        Not linked
                      </span>
                    )}
                  </div>
                  <p className="text-xs leading-relaxed text-rc-muted">{p.description}</p>
                  {conn && (
                    <p className="font-mono text-[11px] text-[#FF9566]">
                      {conn.accountLabel}
                    </p>
                  )}
                  {!configured && !conn && (
                    <p className="text-[10.5px] text-rc-muted/80">
                      Server setup required: <code>{p.envHint}</code>
                    </p>
                  )}
                </div>

                {conn ? (
                  <Button
                    size="sm"
                    variant="danger"
                    disabled={busy}
                    leftIcon={<Unlink className="h-3.5 w-3.5" aria-hidden="true" />}
                    onClick={() => void handleDisconnect(p.id)}
                  >
                    Disconnect
                  </Button>
                ) : (
                  <Button
                    size="sm"
                    variant="primary"
                    disabled={busy}
                    leftIcon={
                      busy ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                      ) : (
                        <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                      )
                    }
                    onClick={() => void handleConnect(p.id)}
                  >
                    Connect {p.name}
                  </Button>
                )}
              </div>
            );
          })}
        </div>
      )}
    </Card>
  );
}
