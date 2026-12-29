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
  "Use Bold Pop",
  "Use Paper Label",
  "Use Minimal Serif",
  "Use Box Highlight",
  "Apply Warm Film look",
  "Add a zoom pulse",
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
      "Try asking for 'Bold Pop', 'Glow', 'Paper Label', 'Gradient', 'Minimal Serif', 'Box Highlight', 'Warm Film look', 'Add zoom pulse', or 'Make captions bigger'.";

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
    } else if (lower.includes("glow") && !lower.includes("overlay") && !lower.includes("effect")) {
      updateSubtitleStyle({ preset: "glow", uppercase: false });
      reply = "Switched subtitles to Glow.";
    } else if (lower.includes("bigger") || lower.includes("larger")) {
      updateSubtitleStyle({ fontSize: Math.min(110, doc.subtitleStyle.fontSize + 12) });
      reply = `Increased subtitle size to ${Math.min(110, doc.subtitleStyle.fontSize + 12)}px.`;
    } else if (lower.includes("smaller")) {
      updateSubtitleStyle({ fontSize: Math.max(36, doc.subtitleStyle.fontSize - 10) });
      reply = `Reduced subtitle size to ${Math.max(36, doc.subtitleStyle.fontSize - 10)}px.`;
    } else if (lower.includes("warm")) {
      applyColourPreset("warm-film");
      reply = "Applied the Warm Film colour preset.";
    } else if (lower.includes("b&w") || lower.includes("black and white") || lower.includes("mono")) {
      applyColourPreset("crisp-bw");
      reply = "Applied the Crisp B&W colour preset.";
    } else if (lower.includes("cinematic")) {
      applyColourPreset("cinematic");
      reply = "Applied the Cinematic colour look.";
    } else if (lower.includes("neon")) {
      applyColourPreset("neon-night");
      reply = "Applied the Neon Night colour grade.";
    } else if (lower.includes("reset colour") || lower.includes("reset color")) {
      applyColourPreset("none");
      reply = "Reset colour grading back to Original.";
    } else if (lower.includes("zoom")) {
      addEffect({
        id: `fx-zoom-chat-${Date.now()}`,
        type: "zoom-pulse",
        from: currentFrame,
        to: Math.min(currentFrame + 90, totalFrames),
        params: { intensity: 1.12 },
      });
      reply = `Added Zoom Pulse effect from frame ${currentFrame} to ${Math.min(currentFrame + 90, totalFrames)}.`;
    } else if (lower.includes("glow")) {
      addEffect({
        id: `fx-glow-chat-${Date.now()}`,
        type: "glow",
        from: 0,
        to: totalFrames,
        params: { strength: 0.55 },
      });
      reply = "Added a Warm Glow overlay across the clip.";
    } else if (lower.includes("remove shake") || lower.includes("clear camera shake")) {
      const shakes = doc.effects.filter((fx) => fx.type === "shake");
      if (shakes.length > 0) {
        shakes.forEach((s) => removeEffect(s.id));
        reply = `Removed ${shakes.length} camera shake effect${shakes.length > 1 ? "s" : ""}.`;
      } else {
        reply = "There are no camera shake effects currently applied.";
      }
    } else if (lower.includes("shake")) {
      addEffect({
        id: `fx-shake-chat-${Date.now()}`,
        type: "shake",
        from: currentFrame,
        to: Math.min(currentFrame + 60, totalFrames),
        params: { amplitude: 10 },
      });
      reply = `Added Camera Shake from frame ${currentFrame} to ${Math.min(currentFrame + 60, totalFrames)}.`;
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
