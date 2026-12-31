"use client";

import * as React from "react";
import { Composition } from "remotion";
import {
  ReelComposition,
  type ReelCompositionProps,
} from "@/components/editor/remotion/reel-composition";
import type { EditDoc } from "@/types/edit-doc";

const DEFAULT_DOC: EditDoc = {
  clipId: "preview",
  fps: 30,
  trim: { from: 0, to: 150 },
  words: [
    { text: "One", from: 10, to: 24 },
    { text: "sharp", from: 25, to: 39 },
    { text: "hook", from: 40, to: 54 },
    { text: "first.", from: 55, to: 72 },
  ],
  subtitleStyle: {
    preset: "gradient",
    fontSize: 64,
    accentColor: "#FF7A45",
    textColor: "#F4F4F6",
    positionY: 70,
    uppercase: false,
  },
  effects: [
    {
      id: "fx-progress-default",
      type: "progress-bar",
      from: 0,
      to: 150,
      params: { height: 14, color: "#FF7A45" },
    },
  ],
  colour: {
    strength: 100,
    brightness: 100,
    contrast: 100,
    saturation: 100,
    temperature: 0,
    exposure: 0,
    preset: "natural",
  },
};

/**
 * Shared Remotion Root used by `@remotion/renderer` on the worker to render
 * the exact same `ReelComposition` previewed in `@remotion/player`.
 */
export const RemotionRoot: React.FC = () => {
  return (
    <Composition
      id="ReelCraftExport"
      component={ReelComposition}
      durationInFrames={150}
      fps={30}
      width={1080}
      height={1920}
      defaultProps={
        {
          doc: DEFAULT_DOC,
          title: "ReelCraft Export",
          hookQuote: "One sharp hook first.",
          videoUrl: undefined,
        } satisfies ReelCompositionProps
      }
      calculateMetadata={({ props }: { props: ReelCompositionProps }) => {
        const doc = props.doc;
        const baseFps = doc.fps ?? 30;
        const outFps = props.exportFps ?? baseFps;
        const baseDuration = Math.max(
          30,
          Math.round(doc.trim.to - doc.trim.from)
        );
        const rawFrames = Math.max(doc.trim.to, baseDuration);
        const durationInFrames =
          outFps !== baseFps ? Math.round((rawFrames / baseFps) * outFps) : rawFrames;

        return {
          durationInFrames: Math.max(30, durationInFrames),
          fps: outFps,
          width: props.exportWidth ?? 1080,
          height: props.exportHeight ?? 1920,
        };
      }}
    />
  );
};
