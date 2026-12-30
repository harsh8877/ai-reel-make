"use client";

import * as React from "react";
import { Loader2, Send, Sparkles, Undo2, User } from "lucide-react";
import { Button, toast } from "@/components/ui";
import { chatEditClip } from "@/lib/api";
import { applyEditActionsToDoc, type EditAction } from "@/lib/edit-actions";
import { useEditDocStore } from "@/stores/edit-doc-store";
import { cn } from "@/lib/cn";

interface ChatMessage {
  id: string;
  role: "assistant" | "user";
  text: string;
  actions?: EditAction[];
}

const MULTILINGUAL_PROMPTS = [
  "Bold Pop + Warm colour",
  "Add punch zoom & flash",
  "सबटाइटल बड़े करो और ग्लो लगाओ",
  "બોલ્ડ પોપ અને ગરમ રંગ કરો",
];

export function ChatPanel() {
  const doc = useEditDocStore((s) => s.doc);
  const currentFrame = useEditDocStore((s) => s.currentFrame);
  const totalFrames = useEditDocStore((s) => s.totalFrames);
  const pastCount = useEditDocStore((s) => s.past.length);
  const mutateDoc = useEditDocStore((s) => s.mutateDoc);
  const undo = useEditDocStore((s) => s.undo);

  const [input, setInput] = React.useState("");
  const [isSending, setIsSending] = React.useState(false);
  const [messages, setMessages] = React.useState<ChatMessage[]>([
    {
      id: "welcome",
      role: "assistant",
      text: "Ask in English, Hindi (हिंदी), or Gujarati (ગુજરાતી). Edits run through the Express LLM endpoint as validated JSON actions with Undo.",
    },
  ]);

  const listRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    listRef.current?.scrollTo({
      top: listRef.current.scrollHeight,
      behavior: "smooth",
    });
  }, [messages.length, isSending]);

  const handleSend = async (rawText: string) => {
    const prompt = rawText.trim();
    if (!prompt || !doc || isSending) return;

    setMessages((prev) => [
      ...prev,
      { id: `u-${Date.now()}`, role: "user", text: prompt },
    ]);
    setInput("");
    setIsSending(true);

    try {
      const response = await chatEditClip(doc.clipId, {
        message: prompt,
        currentFrame,
        editDoc: doc,
      });

      let appliedActions: EditAction[] = [];

      if (response.actions.length > 0) {
        mutateDoc((draft) => {
          const result = applyEditActionsToDoc(draft, response.actions, totalFrames);
          appliedActions = result.appliedActions;
          return result.nextDoc;
        });
      }

      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: "assistant",
          text: response.summary,
          actions: appliedActions,
        },
      ]);

      if (response.rejectedCount > 0) {
        toast.warning(
          `Skipped ${response.rejectedCount} invalid action${response.rejectedCount > 1 ? "s" : ""}`,
          "Only validated JSON actions were applied."
        );
      }
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Unable to reach the editing API.";
      setMessages((prev) => [
        ...prev,
        {
          id: `e-${Date.now()}`,
          role: "assistant",
          text: message,
        },
      ]);
      toast.error("Chat edit failed", message);
    } finally {
      setIsSending(false);
    }
  };

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div ref={listRef} className="flex-1 space-y-3 overflow-y-auto pr-1">
        {messages.map((msg, idx) => {
          const isLatestAssistantWithActions =
            msg.role === "assistant" &&
            msg.actions &&
            msg.actions.length > 0 &&
            idx === messages.length - 1;

          return (
            <div
              key={msg.id}
              className={cn("flex gap-2.5", msg.role === "user" && "flex-row-reverse")}
            >
              <span
                className={cn(
                  "mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border",
                  msg.role === "assistant"
                    ? "border-rc-accent-start/40 bg-rc-accent-start/12 text-[#FF8866]"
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
                  "max-w-[86%] space-y-2 rounded-[14px] px-3.5 py-2.5 text-xs leading-relaxed",
                  msg.role === "assistant"
                    ? "border border-rc-border bg-rc-bg/80 text-rc-text"
                    : "bg-rc-gradient text-white shadow-rc-sm"
                )}
              >
                <p>{msg.text}</p>

                {msg.actions && msg.actions.length > 0 && (
                  <div className="flex flex-wrap gap-1 pt-0.5">
                    {msg.actions.map((act, i) => (
                      <span
                        key={`${msg.id}-act-${i}`}
                        className="rounded-full border border-white/12 bg-rc-raised px-2 py-0.5 font-mono text-[10px] text-[#FF9566]"
                      >
                        {act.action}
                      </span>
                    ))}
                  </div>
                )}

                {isLatestAssistantWithActions && pastCount > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      undo();
                      toast({
                        title: "Edit undone",
                        description: "Reverted the last chat edit turn.",
                      });
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border border-white/12 bg-rc-surface px-2 py-1 text-[10px] font-medium text-rc-muted transition-colors hover:border-white/25 hover:text-rc-text rc-focus-ring"
                  >
                    <Undo2 className="h-3 w-3" aria-hidden="true" />
                    Undo turn
                  </button>
                )}
              </div>
            </div>
          );
        })}

        {isSending && (
          <div className="flex items-center gap-2 text-xs text-rc-muted">
            <span className="flex h-7 w-7 items-center justify-center rounded-full border border-rc-accent-start/40 bg-rc-accent-start/12 text-[#FF8866]">
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            </span>
            <span>Applying edits…</span>
          </div>
        )}
      </div>

      <div className="mt-3 flex flex-wrap gap-1.5 border-t border-rc-border pt-3">
        {MULTILINGUAL_PROMPTS.map((q) => (
          <button
            key={q}
            type="button"
            disabled={isSending}
            onClick={() => void handleSend(q)}
            className="rounded-full border border-rc-border bg-rc-bg/70 px-2.5 py-1 text-[11px] text-rc-muted transition-colors hover:border-rc-accent-start/50 hover:text-rc-text disabled:opacity-45 rc-focus-ring"
          >
            {q}
          </button>
        ))}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void handleSend(input);
        }}
        className="mt-3 flex items-center gap-2"
      >
        <input
          type="text"
          value={input}
          disabled={isSending}
          onChange={(e) => setInput(e.target.value)}
          placeholder="English / हिंदी / ગુજરાતી…"
          className="h-10 min-w-0 flex-1 rounded-rc-md border border-rc-border bg-rc-bg px-3.5 text-xs text-rc-text placeholder:text-rc-muted outline-none transition-colors focus:border-rc-accent-start disabled:opacity-50"
        />
        <Button
          type="submit"
          size="icon"
          variant="primary"
          disabled={!input.trim() || isSending}
          isLoading={isSending}
          aria-label="Send edit instruction"
          className="h-10 w-10 shrink-0"
        >
          <Send className="h-4 w-4" aria-hidden="true" />
        </Button>
      </form>
    </div>
  );
}
