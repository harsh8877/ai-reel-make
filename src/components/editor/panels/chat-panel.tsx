"use client";

import * as React from "react";
import { Send, Sparkles, User } from "lucide-react";
import { Button } from "@/components/ui";
import { useEditDocStore } from "@/stores/edit-doc-store";
import { cn } from "@/lib/cn";

interface ChatMessage {
  id: string;
  role: "assistant" | "user";
  text: string;
}

const QUICK_PROMPTS = [
  "Add punch zoom",
  "Add flash transition",
  "Add keyword stack",
  "Add B&W moment",
  "Apply Warm colour",
  "Apply Cinematic colour",
];

export function ChatPanel() {
  const doc = useEditDocStore((s) => s.doc);
  const currentFrame = useEditDocStore((s) => s.currentFrame);
  const totalFrames = useEditDocStore((s) => s.totalFrames);
  const updateSubtitleStyle = useEditDocStore((s) => s.updateSubtitleStyle);
  const applyColourPreset = useEditDocStore((s) => s.applyColourPreset);
  const addEffect = useEditDocStore((s) => s.addEffect);
  const removeEffect = useEditDocStore((s) => s.removeEffect);
  const setTrim = useEditDocStore((s) => s.setTrim);

  const [input, setInput] = React.useState("");
  const [messages, setMessages] = React.useState<ChatMessage[]>([
    {
      id: "welcome",
      role: "assistant",
      text: "Ask me to adjust captions, add effects, change colour grading, or trim frames. Every edit is saved to EditDoc JSON and supports Undo/Redo.",
    },
  ]);

  const listRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: "smooth" });
  }, [messages.length]);

  const applyPrompt = (rawText: string) => {
    const prompt = rawText.trim();
    if (!prompt || !doc) return;

    const userMsg: ChatMessage = { id: `u-${Date.now()}`, role: "user", text: prompt };
    const lower = prompt.toLowerCase();
    let reply =
      "Try 'Add punch zoom', 'Add slow zoom', 'Add flash transition', 'Add B&W moment', 'Add keyword stack', 'Add progress bar', or colour presets 'Natural', 'Warm', 'Cool', 'Mono', 'Cinematic'.";

    if (lower.includes("bold pop") || lower.includes("uppercase")) {
      updateSubtitleStyle({ preset: "bold-pop", uppercase: true });
      reply = "Switched subtitle style to Bold Pop with uppercase casing.";
    } else if (lower.includes("paper")) {
      updateSubtitleStyle({ preset: "paper-label", uppercase: false });
      reply = "Switched subtitles to Paper Label sticker strips.";
    } else if (lower.includes("serif") || lower.includes("minimal")) {
      updateSubtitleStyle({ preset: "minimal-serif", uppercase: false });
      reply = "Switched subtitles to Minimal Serif.";
    } else if (lower.includes("box")) {
      updateSubtitleStyle({ preset: "box-highlight", uppercase: false });
      reply = "Switched subtitles to Box Highlight.";
    } else if (lower.includes("gradient")) {
      updateSubtitleStyle({ preset: "gradient", uppercase: false });
      reply = "Switched subtitles to Gradient.";
    } else if (lower.includes("glow")) {
      updateSubtitleStyle({ preset: "glow", uppercase: false });
      reply = "Switched subtitles to Glow.";
    } else if (lower.includes("bigger") || lower.includes("larger")) {
      updateSubtitleStyle({ fontSize: Math.min(104, doc.subtitleStyle.fontSize + 12) });
      reply = `Increased subtitle size to ${Math.min(104, doc.subtitleStyle.fontSize + 12)}px.`;
    } else if (lower.includes("smaller")) {
      updateSubtitleStyle({ fontSize: Math.max(36, doc.subtitleStyle.fontSize - 10) });
      reply = `Reduced subtitle size to ${Math.max(36, doc.subtitleStyle.fontSize - 10)}px.`;
    } else if (lower.includes("warm")) {
      applyColourPreset("warm");
      reply = "Applied the Warm colour preset.";
    } else if (lower.includes("cool")) {
      applyColourPreset("cool");
      reply = "Applied the Cool colour preset.";
    } else if (lower.includes("mono") || lower.includes("b&w colour")) {
      applyColourPreset("mono");
      reply = "Applied the Mono colour preset.";
    } else if (lower.includes("cinematic")) {
      applyColourPreset("cinematic");
      reply = "Applied the Cinematic colour preset.";
    } else if (lower.includes("natural") || lower.includes("reset colour") || lower.includes("reset color")) {
      applyColourPreset("natural");
      reply = "Reset colour preset back to Natural.";
    } else if (lower.includes("punch zoom")) {
      addEffect({
        id: `fx-punch-chat-${Date.now()}`,
        type: "punch-zoom",
        from: currentFrame,
        to: Math.min(currentFrame + 60, totalFrames),
        params: { scale: 1.18 },
      });
      reply = `Added Punch Zoom from frame ${currentFrame} to ${Math.min(currentFrame + 60, totalFrames)}.`;
    } else if (lower.includes("slow zoom")) {
      addEffect({
        id: `fx-slow-chat-${Date.now()}`,
        type: "slow-zoom",
        from: currentFrame,
        to: Math.min(currentFrame + 150, totalFrames),
        params: { endScale: 1.14 },
      });
      reply = `Added Slow Zoom from frame ${currentFrame} to ${Math.min(currentFrame + 150, totalFrames)}.`;
    } else if (lower.includes("flash")) {
      addEffect({
        id: `fx-flash-chat-${Date.now()}`,
        type: "flash-transition",
        from: currentFrame,
        to: Math.min(currentFrame + 18, totalFrames),
        params: { intensity: 0.9, color: "#FFFFFF" },
      });
      reply = `Added Flash Transition at frame ${currentFrame}.`;
    } else if (lower.includes("b&w") || lower.includes("black and white")) {
      addEffect({
        id: `fx-bw-chat-${Date.now()}`,
        type: "bw-moment",
        from: currentFrame,
        to: Math.min(currentFrame + 90, totalFrames),
        params: { amount: 1, contrast: 1.16 },
      });
      reply = `Added B&W Moment from frame ${currentFrame} to ${Math.min(currentFrame + 90, totalFrames)}.`;
    } else if (lower.includes("keyword")) {
      addEffect({
        id: `fx-kw-chat-${Date.now()}`,
        type: "keyword-stack",
        from: currentFrame,
        to: Math.min(currentFrame + 110, totalFrames),
        params: { keywords: "HOOK,PACING,CLARITY", color: "#FF7A45" },
      });
      reply = `Added Keyword Stack from frame ${currentFrame} to ${Math.min(currentFrame + 110, totalFrames)}.`;
    } else if (lower.includes("progress bar")) {
      addEffect({
        id: `fx-prog-chat-${Date.now()}`,
        type: "progress-bar",
        from: 0,
        to: totalFrames,
        params: { height: 14, color: "#FF7A45" },
      });
      reply = "Added Progress Bar across the full clip.";
    } else if (lower.includes("clear effects")) {
      doc.effects.forEach((fx) => removeEffect(fx.id));
      reply = "Cleared all effects from the timeline.";
    } else if (lower.includes("trim")) {
      const match = lower.match(/(\d+)/);
      const frames = match ? Number(match[1]) : 30;
      setTrim(Math.min(doc.trim.from + frames, totalFrames - 30), doc.trim.to);
      reply = `Trimmed start forward by ${frames} frames (at 30 fps).`;
    }

    const assistantMsg: ChatMessage = {
      id: `a-${Date.now() + 1}`,
      role: "assistant",
      text: reply,
    };

    setMessages((prev) => [...prev, userMsg, assistantMsg]);
    setInput("");
  };

  return (
    <div className="flex h-full min-h-0 flex-col">
      {/* Message stream */}
      <div ref={listRef} className="flex-1 space-y-3 overflow-y-auto pr-1">
        {messages.map((msg) => (
          <div
            key={msg.id}
            className={cn(
              "flex gap-2.5",
              msg.role === "user" && "flex-row-reverse"
            )}
          >
            <span
              className={cn(
                "mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border",
                msg.role === "assistant"
                  ? "border-[#FF7A45]/40 bg-[#FF7A45]/12 text-[#FF8866]"
                  : "border-white/15 bg-rc-raised text-rc-text"
              )}
            >
              {msg.role === "assistant" ? (
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <User className="h-3.5 w-3.5" aria-hidden="true" />
              )}
            </span>

            <div
              className={cn(
                "max-w-[85%] rounded-[14px] px-3.5 py-2.5 text-xs leading-relaxed",
                msg.role === "assistant"
                  ? "border border-rc-border bg-rc-bg/80 text-rc-text"
                  : "bg-rc-gradient text-white shadow-[var(--shadow-rc-sm)]"
              )}
            >
              {msg.text}
            </div>
          </div>
        ))}
      </div>

      {/* Quick suggestions */}
      <div className="mt-3 flex flex-wrap gap-1.5 border-t border-rc-border pt-3">
        {QUICK_PROMPTS.map((q) => (
          <button
            key={q}
            type="button"
            onClick={() => applyPrompt(q)}
            className="rounded-full border border-rc-border bg-rc-bg/70 px-2.5 py-1 text-[11px] text-rc-muted transition-colors hover:border-[#FF7A45]/50 hover:text-rc-text rc-focus-ring"
          >
            {q}
          </button>
        ))}
      </div>

      {/* Input form */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          applyPrompt(input);
        }}
        className="mt-3 flex items-center gap-2"
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask to edit captions, effects…"
          className="h-10 min-w-0 flex-1 rounded-[12px] border border-rc-border bg-rc-bg px-3.5 text-xs text-rc-text placeholder:text-rc-muted outline-none transition-colors focus:border-[#FF7A45]"
        />
        <Button
          type="submit"
          size="icon"
          variant="primary"
          disabled={!input.trim()}
          aria-label="Send edit instruction"
          className="h-10 w-10 shrink-0"
        >
          <Send className="h-4 w-4" aria-hidden="true" />
        </Button>
      </form>
    </div>
  );
}
