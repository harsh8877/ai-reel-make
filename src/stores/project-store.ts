"use client";

import { create } from "zustand";
import type { CaptionStyle, ReelClip, SourceProject } from "@/types/reel";

const SEED_PROJECT: SourceProject = {
  id: "proj-founder-podcast-ep14",
  title: "Building Viral Products — Ep. 14",
  fileName: "founder-podcast-ep14-4k.mp4",
  fileSizeBytes: 1_842_000_000,
  durationSec: 2740,
  resolution: "3840 × 2160",
  uploadedAt: "2 hours ago",
  status: "ready",
  progress: 100,
  reelsCount: 4,
};

const SEED_REELS: ReelClip[] = [
  {
    id: "reel-hook-01",
    projectId: SEED_PROJECT.id,
    title: "The 3-Second Retention Rule",
    hookQuote: "Most creators lose 70% of viewers before the first breath.",
    whyThisMoment: "Bold contrarian claim in the opening line with sharp vocal lift.",
    viralScore: 96,
    startSec: 184,
    endSec: 226,
    durationSec: 42,
    aspectRatio: "9:16",
    status: "ready",
    captionStyle: "kinetic",
    accentGradient: "from-[#FF7A45]/35 via-[#FF3D77]/20 to-[#0B0B0F]",
    tags: ["Hook", "Growth", "Retention"],
    volume: 92,
    zoom: 112,
    captions: [
      { id: "c1", text: "Most creators lose 70% of viewers", startSec: 0, endSec: 2.8, highlightWords: ["70%"] },
      { id: "c2", text: "before the very first breath.", startSec: 2.8, endSec: 5.2, highlightWords: ["first", "breath"] },
      { id: "c3", text: "Open with tension, not an intro.", startSec: 5.2, endSec: 8.6, highlightWords: ["tension"] },
    ],
  },
  {
    id: "reel-hook-02",
    projectId: SEED_PROJECT.id,
    title: "Why Minimal Editing Wins",
    hookQuote: "Every cut needs a reason—otherwise it kills momentum.",
    whyThisMoment: "Tight standalone takeaway with a crisp pause before the punchline.",
    viralScore: 91,
    startSec: 642,
    endSec: 681,
    durationSec: 39,
    aspectRatio: "9:16",
    status: "ready",
    captionStyle: "bold-pop",
    accentGradient: "from-[#7C3AED]/30 via-[#FF3D77]/20 to-[#0B0B0F]",
    tags: ["Editing", "Pacing"],
    volume: 88,
    zoom: 105,
    captions: [
      { id: "c4", text: "Every cut needs a clear reason.", startSec: 0, endSec: 3.1, highlightWords: ["reason"] },
      { id: "c5", text: "Otherwise it quietly kills momentum.", startSec: 3.1, endSec: 6.4, highlightWords: ["momentum"] },
    ],
  },
  {
    id: "reel-hook-03",
    projectId: SEED_PROJECT.id,
    title: "Framing Talking Heads for 9:16",
    hookQuote: "Keep eyes on the upper third so captions never fight the face.",
    whyThisMoment: "Practical tip that viewers tend to bookmark and rewatch.",
    viralScore: 88,
    startSec: 1210,
    endSec: 1258,
    durationSec: 48,
    aspectRatio: "9:16",
    status: "exported",
    captionStyle: "minimal",
    accentGradient: "from-[#FF7A45]/30 via-[#F59E0B]/15 to-[#0B0B0F]",
    tags: ["Framing", "Captions"],
    volume: 95,
    zoom: 118,
    captions: [
      { id: "c6", text: "Keep eyes on the upper third.", startSec: 0, endSec: 2.9, highlightWords: ["upper", "third"] },
      { id: "c7", text: "Captions should guide, never fight.", startSec: 2.9, endSec: 6.2, highlightWords: ["guide"] },
    ],
  },
  {
    id: "reel-hook-04",
    projectId: SEED_PROJECT.id,
    title: "Turning One Pod Into 12 Posts",
    hookQuote: "Record once at high intent, then distribute across every feed.",
    whyThisMoment: "Clear workflow summary with strong closing energy for looping.",
    viralScore: 84,
    startSec: 1945,
    endSec: 1982,
    durationSec: 37,
    aspectRatio: "9:16",
    status: "draft",
    captionStyle: "subtitle",
    accentGradient: "from-[#3B82F6]/30 via-[#FF3D77]/15 to-[#0B0B0F]",
    tags: ["Workflow", "Distribution"],
    volume: 85,
    zoom: 100,
    captions: [
      { id: "c8", text: "Record once at high intent.", startSec: 0, endSec: 2.7, highlightWords: ["high", "intent"] },
      { id: "c9", text: "Distribute natively across every feed.", startSec: 2.7, endSec: 5.9, highlightWords: ["natively"] },
    ],
  },
];

interface ProjectStoreState {
  projects: SourceProject[];
  reels: ReelClip[];
  activeProjectId: string;
  setActiveProject: (projectId: string) => void;
  addUploadedProject: (file: File, videoObjectUrl: string, durationSec: number) => SourceProject;
  addProjectWithReels: (project: SourceProject, reels: ReelClip[]) => void;
  updateProjectProgress: (projectId: string, progress: number, status: SourceProject["status"]) => void;
  updateReelSettings: (
    reelId: string,
    patch: Partial<Pick<ReelClip, "title" | "captionStyle" | "volume" | "zoom" | "status">>
  ) => void;
  deleteReel: (reelId: string) => ReelClip | undefined;
  restoreReel: (reel: ReelClip) => void;
  getReelById: (reelId: string) => ReelClip | undefined;
}

export const useProjectStore = create<ProjectStoreState>((set, get) => ({
  projects: [SEED_PROJECT],
  reels: SEED_REELS,
  activeProjectId: SEED_PROJECT.id,
  setActiveProject: (projectId) => set({ activeProjectId: projectId }),
  addUploadedProject: (file, videoObjectUrl, durationSec) => {
    const id = `proj-${Date.now()}`;
    const baseName = file.name.replace(/\.[^/.]+$/, "").replace(/[-_]+/g, " ");
    const safeDuration = durationSec > 0 ? durationSec : 640;

    const newProject: SourceProject = {
      id,
      title: baseName || "Untitled Upload",
      fileName: file.name,
      fileSizeBytes: file.size,
      durationSec: safeDuration,
      resolution: "1920 × 1080",
      uploadedAt: "Just now",
      status: "analyzing",
      progress: 12,
      videoObjectUrl,
      reelsCount: 0,
    };

    set((state) => ({
      projects: [newProject, ...state.projects],
      activeProjectId: id,
    }));

    return newProject;
  },
  addProjectWithReels: (project, reels) => {
    set((state) => ({
      projects: [project, ...state.projects.filter((p) => p.id !== project.id)],
      reels: [...reels, ...state.reels.filter((r) => r.projectId !== project.id)],
      activeProjectId: project.id,
    }));
  },
  updateProjectProgress: (projectId, progress, status) => {
    set((state) => {
      const updatedProjects = state.projects.map((p) =>
        p.id === projectId
          ? {
              ...p,
              progress,
              status,
              reelsCount: status === "ready" ? Math.max(p.reelsCount, 3) : p.reelsCount,
            }
          : p
      );

      if (status !== "ready") {
        return { projects: updatedProjects };
      }

      const alreadyHasReels = state.reels.some((r) => r.projectId === projectId);
      if (alreadyHasReels) {
        return { projects: updatedProjects };
      }

      const source = updatedProjects.find((p) => p.id === projectId);
      const safeTitle = source?.title ?? "Uploaded Video";
      const generated: ReelClip[] = [
        {
          id: `${projectId}-reel-1`,
          projectId,
          title: `${safeTitle} — Opening Hook`,
          hookQuote: "Strong vocal energy peak detected within the first segment.",
          whyThisMoment: "Immediate energy peak gives the opening seconds strong forward pull.",
          viralScore: 94,
          startSec: 12,
          endSec: 46,
          durationSec: 34,
          aspectRatio: "9:16",
          status: "ready",
          captionStyle: "kinetic" as CaptionStyle,
          accentGradient: "from-[#FF7A45]/35 via-[#FF3D77]/20 to-[#0B0B0F]",
          tags: ["AI Hook", "Auto-Framed"],
          volume: 90,
          zoom: 108,
          captions: [
            { id: `${projectId}-c1`, text: "High-retention opening segment", startSec: 0, endSec: 3.2, highlightWords: ["High-retention"] },
            { id: `${projectId}-c2`, text: "Auto-centered on primary speaker", startSec: 3.2, endSec: 6.4, highlightWords: ["primary", "speaker"] },
          ],
        },
        {
          id: `${projectId}-reel-2`,
          projectId,
          title: `${safeTitle} — Key Takeaway`,
          hookQuote: "Concise punchline with high audience-share potential.",
          whyThisMoment: "Self-contained explanation with a clear takeaway and tight pacing.",
          viralScore: 89,
          startSec: 78,
          endSec: 118,
          durationSec: 40,
          aspectRatio: "9:16",
          status: "ready",
          captionStyle: "bold-pop" as CaptionStyle,
          accentGradient: "from-[#7C3AED]/30 via-[#FF3D77]/20 to-[#0B0B0F]",
          tags: ["Takeaway", "Caption Ready"],
          volume: 92,
          zoom: 110,
          captions: [
            { id: `${projectId}-c3`, text: "This insight holds maximum clarity", startSec: 0, endSec: 3.0, highlightWords: ["maximum", "clarity"] },
          ],
        },
        {
          id: `${projectId}-reel-3`,
          projectId,
          title: `${safeTitle} — Closing Callout`,
          hookQuote: "Tight ending beat ideal for looping Shorts and Reels.",
          whyThisMoment: "Clean cadence at the end makes this segment loop naturally.",
          viralScore: 85,
          startSec: 145,
          endSec: 179,
          durationSec: 34,
          aspectRatio: "9:16",
          status: "draft",
          captionStyle: "minimal" as CaptionStyle,
          accentGradient: "from-[#FF7A45]/25 via-[#F59E0B]/15 to-[#0B0B0F]",
          tags: ["Loopable", "Outro"],
          volume: 88,
          zoom: 102,
          captions: [
            { id: `${projectId}-c4`, text: "Tight loopable beat for replays", startSec: 0, endSec: 3.1, highlightWords: ["loopable"] },
          ],
        },
      ];

      return {
        projects: updatedProjects,
        reels: [...generated, ...state.reels],
      };
    });
  },
  updateReelSettings: (reelId, patch) => {
    set((state) => ({
      reels: state.reels.map((r) => (r.id === reelId ? { ...r, ...patch } : r)),
    }));
  },
  deleteReel: (reelId) => {
    const target = get().reels.find((r) => r.id === reelId);
    if (!target) return undefined;
    set((state) => ({
      reels: state.reels.filter((r) => r.id !== reelId),
      projects: state.projects.map((p) =>
        p.id === target.projectId
          ? { ...p, reelsCount: Math.max(0, p.reelsCount - 1) }
          : p
      ),
    }));
    return target;
  },
  restoreReel: (reel) => {
    set((state) => {
      if (state.reels.some((r) => r.id === reel.id)) return state;
      return {
        reels: [reel, ...state.reels],
        projects: state.projects.map((p) =>
          p.id === reel.projectId ? { ...p, reelsCount: p.reelsCount + 1 } : p
        ),
      };
    });
  },
  getReelById: (reelId) => get().reels.find((r) => r.id === reelId),
}));
