import { createPresignedReadUrl } from "../config/r2.js";
import { Clip } from "../models/Clip.js";
import { Job } from "../models/Job.js";
import { SocialConnection } from "../models/SocialConnection.js";
import { SocialPost } from "../models/SocialPost.js";
import { decryptSecret } from "../services/token-crypto.js";

async function publishInstagramReel(params: {
  igUserId: string;
  accessToken: string;
  videoUrl: string;
  caption: string;
}): Promise<{ externalPostId: string }> {
  // Step 1: Create Reels media container
  const createRes = await fetch(
    `https://graph.facebook.com/v20.0/${encodeURIComponent(params.igUserId)}/media`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        media_type: "REELS",
        video_url: params.videoUrl,
        caption: params.caption.slice(0, 2200),
        access_token: params.accessToken,
      }),
    }
  );
  const createJson = (await createRes.json()) as {
    id?: string;
    error?: { message?: string };
  };
  if (!createRes.ok || !createJson.id) {
    throw new Error(createJson.error?.message || `IG container creation failed (${createRes.status})`);
  }

  // Step 2: Publish container
  const pubRes = await fetch(
    `https://graph.facebook.com/v20.0/${encodeURIComponent(params.igUserId)}/media_publish`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        creation_id: createJson.id,
        access_token: params.accessToken,
      }),
    }
  );
  const pubJson = (await pubRes.json()) as {
    id?: string;
    error?: { message?: string };
  };
  if (!pubRes.ok || !pubJson.id) {
    throw new Error(pubJson.error?.message || `IG publish failed (${pubRes.status})`);
  }

  return { externalPostId: pubJson.id };
}

async function publishYouTubeShort(params: {
  accessToken: string;
  videoUrl: string;
  title: string;
  description: string;
}): Promise<{ externalPostId: string }> {
  const videoRes = await fetch(params.videoUrl);
  if (!videoRes.ok) {
    throw new Error(`Could not fetch exported MP4 for YouTube upload (${videoRes.status})`);
  }
  const videoBytes = Buffer.from(await videoRes.arrayBuffer());

  // Start resumable upload session on YouTube Data API v3
  const initRes = await fetch(
    "https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status",
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${params.accessToken}`,
        "Content-Type": "application/json; charset=UTF-8",
        "X-Upload-Content-Length": String(videoBytes.length),
        "X-Upload-Content-Type": "video/mp4",
      },
      body: JSON.stringify({
        snippet: {
          title: `${params.title.slice(0, 88)} #Shorts`,
          description: params.description.slice(0, 4900),
          categoryId: "22",
        },
        status: {
          privacyStatus: "public",
          selfDeclaredMadeForKids: false,
        },
      }),
    }
  );

  const uploadUrl = initRes.headers.get("location");
  if (!initRes.ok || !uploadUrl) {
    const errText = await initRes.text().catch(() => "");
    throw new Error(`YouTube upload init failed (${initRes.status}): ${errText.slice(0, 180)}`);
  }

  const putRes = await fetch(uploadUrl, {
    method: "PUT",
    headers: {
      "Content-Type": "video/mp4",
      "Content-Length": String(videoBytes.length),
    },
    body: videoBytes,
  });

  const putJson = (await putRes.json().catch(() => ({}))) as { id?: string; error?: { message?: string } };
  if (!putRes.ok || !putJson.id) {
    throw new Error(putJson.error?.message || `YouTube upload failed (${putRes.status})`);
  }

  return { externalPostId: putJson.id };
}

/**
 * Sweep function invoked periodically by the BullMQ worker process.
 * Atomically claims due scheduled SocialPosts, resolves per-user OAuth credentials,
 * fetches the latest exported MP4 URL (or source clip MP4), and publishes live.
 */
export async function processDueSocialPosts(): Promise<{
  processed: number;
  published: number;
  failed: number;
}> {
  const now = new Date();
  let processed = 0;
  let published = 0;
  let failed = 0;

  for (let i = 0; i < 10; i++) {
    // Atomically claim one due post
    const post = await SocialPost.findOneAndUpdate(
      {
        status: "scheduled",
        scheduledAt: { $lte: now },
      },
      {
        $set: { status: "publishing" },
      },
      { new: true, sort: { scheduledAt: 1 } }
    );

    if (!post) break;
    processed += 1;

    try {
      const userConn = await SocialConnection.findOne({
        userId: post.userId,
        platform: post.platform,
      }).lean();

      let accessToken: string | null = null;
      let igUserId: string | null = null;

      if (userConn) {
        accessToken = decryptSecret(userConn.accessTokenEnc);
        igUserId = userConn.accountId;
      } else if (
        post.platform === "instagram_reels" &&
        process.env.IG_ACCESS_TOKEN &&
        process.env.IG_USER_ID
      ) {
        accessToken = process.env.IG_ACCESS_TOKEN;
        igUserId = process.env.IG_USER_ID;
      } else if (post.platform === "youtube_shorts" && process.env.YT_ACCESS_TOKEN) {
        accessToken = process.env.YT_ACCESS_TOKEN;
      }

      if (!accessToken) {
        post.status = "failed";
        post.externalNote = `No connected ${
          post.platform === "instagram_reels" ? "Instagram Reels" : "YouTube Shorts"
        } account found. Connect your account in Settings → Social.`;
        await post.save();
        failed += 1;
        continue;
      }

      // Prefer the latest completed export MP4, falling back to the clip's vertical MP4
      const latestExport = await Job.findOne({
        clipId: post.clipId,
        userId: post.userId,
        type: "export_clip",
        status: "completed",
        outputKey: { $exists: true, $ne: null },
      })
        .sort({ completedAt: -1 })
        .lean();

      const clip = await Clip.findById(post.clipId).select("videoKey title").lean();
      const targetKey = latestExport?.outputKey ?? clip?.videoKey;
      if (!targetKey) {
        throw new Error("No exported or source MP4 found for this clip.");
      }

      const signedVideoUrl = await createPresignedReadUrl(targetKey, 3600);
      const fullCaption = [post.caption, (post.hashtags ?? []).join(" ")]
        .filter(Boolean)
        .join("\n\n");

      const result =
        post.platform === "instagram_reels"
          ? await publishInstagramReel({
              igUserId: igUserId || "",
              accessToken,
              videoUrl: signedVideoUrl,
              caption: fullCaption,
            })
          : await publishYouTubeShort({
              accessToken,
              videoUrl: signedVideoUrl,
              title: post.title || clip?.title || "ReelCraft Short",
              description: fullCaption,
            });

      post.status = "published";
      post.externalPostId = result.externalPostId;
      post.publishedAt = new Date();
      post.externalNote = `Published successfully (${result.externalPostId}).`;
      await post.save();
      published += 1;
    } catch (err) {
      post.status = "failed";
      post.externalNote = (err instanceof Error ? err.message : "Auto-publish failed").slice(
        0,
        290
      );
      await post.save();
      failed += 1;
    }
  }

  return { processed, published, failed };
}
