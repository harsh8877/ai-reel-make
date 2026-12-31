import { Router } from "express";
import { z } from "zod";
import { ALLOWED_ORIGINS } from "../config/env.js";
import { requireAuth } from "../middleware/auth.js";
import { AppError, asyncHandler } from "../middleware/error-handler.js";
import { validate } from "../middleware/validate.js";
import { Clip } from "../models/Clip.js";
import { SocialConnection } from "../models/SocialConnection.js";
import { SOCIAL_PLATFORMS, SocialPost } from "../models/SocialPost.js";
import { objectIdSchema } from "../schemas/project.schema.js";
import { encryptSecret, signOAuthState, verifyOAuthState } from "../services/token-crypto.js";

const createSocialPostSchema = z.object({
  clipId: objectIdSchema,
  platform: z.enum(SOCIAL_PLATFORMS),
  title: z.string().trim().max(160).optional(),
  caption: z.string().trim().max(2200).optional(),
  hashtags: z.array(z.string().trim().max(60)).max(30).optional(),
  scheduledAt: z.string().datetime().optional(),
  publishNow: z.boolean().default(false),
});

const postIdParamsSchema = z.object({
  postId: objectIdSchema,
});

const platformParamsSchema = z.object({
  platform: z.enum(SOCIAL_PLATFORMS),
});

const clipQuerySchema = z.object({
  clipId: objectIdSchema.optional(),
});

function getFrontendUrl(): string {
  return (ALLOWED_ORIGINS[0] || "http://localhost:3000").replace(/\/+$/, "");
}

function getCallbackUrl(platform: (typeof SOCIAL_PLATFORMS)[number], hostHeader: string): string {
  const configured = process.env.OAUTH_REDIRECT_BASE_URL?.replace(/\/+$/, "");
  const base = configured || `http://${hostHeader}`;
  return `${base}/api/social-posts/oauth/${platform}/callback`;
}

export const socialRouter = Router();

/**
 * PUBLIC OAuth Callback: GET /api/social-posts/oauth/:platform/callback
 * Verifies HMAC-signed state, exchanges authorization code for tokens, stores AES-256-GCM
 * encrypted SocialConnection, and redirects back to Settings.
 */
socialRouter.get(
  "/oauth/:platform/callback",
  validate({ params: platformParamsSchema }),
  asyncHandler(async (req, res) => {
    const platform = req.params.platform as (typeof SOCIAL_PLATFORMS)[number];
    const code = typeof req.query.code === "string" ? req.query.code : "";
    const state = typeof req.query.state === "string" ? req.query.state : "";
    const frontend = getFrontendUrl();

    const verified = state ? verifyOAuthState(state) : null;
    if (!verified || verified.platform !== platform || !code) {
      res.redirect(`${frontend}/settings?tab=social&error=invalid_oauth_state`);
      return;
    }

    const redirectUri = getCallbackUrl(platform, req.get("host") || "localhost:4000");

    try {
      if (platform === "instagram_reels") {
        const clientId = process.env.META_APP_ID;
        const clientSecret = process.env.META_APP_SECRET;
        if (!clientId || !clientSecret) {
          res.redirect(`${frontend}/settings?tab=social&error=meta_oauth_not_configured`);
          return;
        }

        const tokenRes = await fetch(
          `https://graph.facebook.com/v20.0/oauth/access_token?client_id=${encodeURIComponent(
            clientId
          )}&redirect_uri=${encodeURIComponent(redirectUri)}&client_secret=${encodeURIComponent(
            clientSecret
          )}&code=${encodeURIComponent(code)}`
        );
        const tokenJson = (await tokenRes.json()) as {
          access_token?: string;
          expires_in?: number;
          error?: { message?: string };
        };
        if (!tokenRes.ok || !tokenJson.access_token) {
          res.redirect(`${frontend}/settings?tab=social&error=meta_token_exchange_failed`);
          return;
        }

        // Fetch linked IG Business account via pages
        const meRes = await fetch(
          `https://graph.facebook.com/v20.0/me/accounts?fields=id,name,instagram_business_account{id,username}&access_token=${encodeURIComponent(
            tokenJson.access_token
          )}`
        );
        const meJson = (await meRes.json()) as {
          data?: Array<{
            name?: string;
            instagram_business_account?: { id?: string; username?: string };
          }>;
        };
        const pageWithIg = meJson.data?.find((p) => p.instagram_business_account?.id);
        const accountId = pageWithIg?.instagram_business_account?.id || "pending-ig-business";
        const accountLabel =
          pageWithIg?.instagram_business_account?.username
            ? `@${pageWithIg.instagram_business_account.username}`
            : pageWithIg?.name || "Instagram Account";

        await SocialConnection.findOneAndUpdate(
          { userId: verified.userId, platform: "instagram_reels" },
          {
            $set: {
              accountId,
              accountLabel,
              accessTokenEnc: encryptSecret(tokenJson.access_token),
              expiresAt: tokenJson.expires_in
                ? new Date(Date.now() + tokenJson.expires_in * 1000)
                : undefined,
              connectedAt: new Date(),
            },
          },
          { upsert: true, new: true }
        );
      } else {
        const clientId = process.env.GOOGLE_OAUTH_CLIENT_ID;
        const clientSecret = process.env.GOOGLE_OAUTH_CLIENT_SECRET;
        if (!clientId || !clientSecret) {
          res.redirect(`${frontend}/settings?tab=social&error=google_oauth_not_configured`);
          return;
        }

        const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
          method: "POST",
          headers: { "Content-Type": "application/x-www-form-urlencoded" },
          body: new URLSearchParams({
            code,
            client_id: clientId,
            client_secret: clientSecret,
            redirect_uri: redirectUri,
            grant_type: "authorization_code",
          }),
        });
        const tokenJson = (await tokenRes.json()) as {
          access_token?: string;
          refresh_token?: string;
          expires_in?: number;
        };
        if (!tokenRes.ok || !tokenJson.access_token) {
          res.redirect(`${frontend}/settings?tab=social&error=google_token_exchange_failed`);
          return;
        }

        const chRes = await fetch(
          "https://www.googleapis.com/youtube/v3/channels?part=snippet&mine=true",
          { headers: { Authorization: `Bearer ${tokenJson.access_token}` } }
        );
        const chJson = (await chRes.json()) as {
          items?: Array<{ id?: string; snippet?: { title?: string } }>;
        };
        const ch = chJson.items?.[0];

        await SocialConnection.findOneAndUpdate(
          { userId: verified.userId, platform: "youtube_shorts" },
          {
            $set: {
              accountId: ch?.id || "youtube-channel",
              accountLabel: ch?.snippet?.title || "YouTube Channel",
              accessTokenEnc: encryptSecret(tokenJson.access_token),
              ...(tokenJson.refresh_token
                ? { refreshTokenEnc: encryptSecret(tokenJson.refresh_token) }
                : {}),
              expiresAt: tokenJson.expires_in
                ? new Date(Date.now() + tokenJson.expires_in * 1000)
                : undefined,
              connectedAt: new Date(),
            },
          },
          { upsert: true, new: true }
        );
      }

      res.redirect(`${frontend}/settings?tab=social&connected=${platform}`);
    } catch {
      res.redirect(`${frontend}/settings?tab=social&error=oauth_callback_error`);
    }
  })
);

/* Authenticated endpoints below */
socialRouter.use(requireAuth);

/**
 * GET /api/social-posts/connections
 * Lists current user's connected OAuth accounts (never exposes tokens).
 */
socialRouter.get(
  "/connections",
  asyncHandler(async (req, res) => {
    const connections = await SocialConnection.find({ userId: req.authUser!.userId })
      .select("platform accountId accountLabel expiresAt connectedAt")
      .lean();

    res.json({
      connections,
      oauthConfigured: {
        instagram_reels: Boolean(process.env.META_APP_ID && process.env.META_APP_SECRET),
        youtube_shorts: Boolean(
          process.env.GOOGLE_OAUTH_CLIENT_ID && process.env.GOOGLE_OAUTH_CLIENT_SECRET
        ),
      },
    });
  })
);

/**
 * GET /api/social-posts/oauth/:platform/start
 * Returns the provider OAuth authorization URL with a signed CSRF state token.
 */
socialRouter.get(
  "/oauth/:platform/start",
  validate({ params: platformParamsSchema }),
  asyncHandler(async (req, res) => {
    const platform = req.params.platform as (typeof SOCIAL_PLATFORMS)[number];
    const redirectUri = getCallbackUrl(platform, req.get("host") || "localhost:4000");
    const state = signOAuthState({
      userId: req.authUser!.userId.toString(),
      platform,
    });

    if (platform === "instagram_reels") {
      const clientId = process.env.META_APP_ID;
      if (!clientId || !process.env.META_APP_SECRET) {
        throw new AppError(
          503,
          "OAUTH_NOT_CONFIGURED",
          "Set META_APP_ID and META_APP_SECRET on the server to connect Instagram Reels accounts."
        );
      }
      const authUrl = `https://www.facebook.com/v20.0/dialog/oauth?client_id=${encodeURIComponent(
        clientId
      )}&redirect_uri=${encodeURIComponent(redirectUri)}&state=${encodeURIComponent(
        state
      )}&scope=${encodeURIComponent("instagram_basic,instagram_content_publish,pages_show_list,pages_read_engagement")}`;
      res.json({ authUrl, platform });
      return;
    }

    const clientId = process.env.GOOGLE_OAUTH_CLIENT_ID;
    if (!clientId || !process.env.GOOGLE_OAUTH_CLIENT_SECRET) {
      throw new AppError(
        503,
        "OAUTH_NOT_CONFIGURED",
        "Set GOOGLE_OAUTH_CLIENT_ID and GOOGLE_OAUTH_CLIENT_SECRET on the server to connect YouTube Shorts accounts."
      );
    }
    const authUrl = `https://accounts.google.com/o/oauth2/v2/auth?client_id=${encodeURIComponent(
      clientId
    )}&redirect_uri=${encodeURIComponent(redirectUri)}&response_type=code&access_type=offline&prompt=consent&state=${encodeURIComponent(
      state
    )}&scope=${encodeURIComponent("https://www.googleapis.com/auth/youtube.upload https://www.googleapis.com/auth/youtube.readonly")}`;
    res.json({ authUrl, platform });
  })
);

/**
 * DELETE /api/social-posts/connections/:platform
 */
socialRouter.delete(
  "/connections/:platform",
  validate({ params: platformParamsSchema }),
  asyncHandler(async (req, res) => {
    const platform = req.params.platform as (typeof SOCIAL_PLATFORMS)[number];
    await SocialConnection.findOneAndDelete({
      userId: req.authUser!.userId,
      platform,
    });
    res.json({ disconnected: true, platform });
  })
);

/**
 * GET /api/social-posts?clipId=...
 * Lists scheduled/published social posts for the current user (plus connection status).
 */
socialRouter.get(
  "/",
  validate({ query: clipQuerySchema }),
  asyncHandler(async (req, res) => {
    const clipId = req.query.clipId as string | undefined;
    const [posts, connections] = await Promise.all([
      SocialPost.find({
        userId: req.authUser!.userId,
        ...(clipId ? { clipId } : {}),
      })
        .sort({ scheduledAt: -1 })
        .limit(50)
        .lean(),
      SocialConnection.find({ userId: req.authUser!.userId }).select("platform").lean(),
    ]);

    const connectedSet = new Set(connections.map((c) => c.platform));

    res.json({
      posts,
      connectors: {
        instagramReels:
          connectedSet.has("instagram_reels") ||
          Boolean(process.env.IG_ACCESS_TOKEN && process.env.IG_USER_ID),
        youtubeShorts:
          connectedSet.has("youtube_shorts") || Boolean(process.env.YT_ACCESS_TOKEN),
      },
    });
  })
);

/**
 * POST /api/social-posts
 * Schedules or queues a reel for the BullMQ auto-publisher worker.
 */
socialRouter.post(
  "/",
  validate({ body: createSocialPostSchema }),
  asyncHandler(async (req, res) => {
    const authUser = req.authUser!;
    const body = req.body as z.infer<typeof createSocialPostSchema>;

    const [clip, userConn] = await Promise.all([
      Clip.findOne({ _id: body.clipId, userId: authUser.userId }).lean(),
      SocialConnection.findOne({
        userId: authUser.userId,
        platform: body.platform,
      }).lean(),
    ]);
    if (!clip) {
      throw new AppError(404, "CLIP_NOT_FOUND", "Clip not found.");
    }

    const scheduledAt = body.publishNow
      ? new Date()
      : body.scheduledAt
        ? new Date(body.scheduledAt)
        : new Date(Date.now() + 60 * 60 * 1000);

    const hasEnvCreds =
      body.platform === "instagram_reels"
        ? Boolean(process.env.IG_ACCESS_TOKEN && process.env.IG_USER_ID)
        : Boolean(process.env.YT_ACCESS_TOKEN);
    const isConnected = Boolean(userConn) || hasEnvCreds;

    const note = isConnected
      ? body.publishNow
        ? "Queued for immediate auto-publish by worker."
        : `Scheduled for auto-publish via ${userConn?.accountLabel || "connected account"}.`
      : `Saved in schedule — connect your ${
          body.platform === "instagram_reels" ? "Instagram Reels" : "YouTube Shorts"
        } account in Settings → Social for auto-publishing.`;

    const post = await SocialPost.create({
      userId: authUser.userId,
      clipId: clip._id,
      projectId: clip.projectId,
      platform: body.platform,
      title: body.title ?? clip.title,
      caption: body.caption ?? clip.caption ?? "",
      hashtags: body.hashtags ?? clip.hashtags ?? [],
      scheduledAt,
      status: "scheduled",
      externalNote: note,
    });

    res.status(201).json({
      post,
      connected: isConnected,
    });
  })
);

/**
 * DELETE /api/social-posts/:postId
 */
socialRouter.delete(
  "/:postId",
  validate({ params: postIdParamsSchema }),
  asyncHandler(async (req, res) => {
    const deleted = await SocialPost.findOneAndDelete({
      _id: req.params.postId,
      userId: req.authUser!.userId,
    }).lean();
    if (!deleted) {
      throw new AppError(404, "POST_NOT_FOUND", "Scheduled post not found.");
    }
    res.json({ deleted: true, id: req.params.postId });
  })
);
