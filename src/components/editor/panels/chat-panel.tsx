"use client";

import * as React from "react";
import { Loader2, Send, Sparkles, Undo2, User } from "lucide-react";
import { Button, toast } from "@/components/ui";
import {
  applyEditActionsToDoc,
  requestChatEdit,
  type EditAction,
} from "@/lib/edit-actions";
import { useEditDocStore } from "@/stores/edit-doc-store";
import { cn } from "@/lib/cn";

interface ChatMessage {
  id: string;
  role: "assistant" | "user";
  text: string;
  actions?: EditAction[];
  source?: "server" | "local";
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
      text: "Describe edits in English, Hindi (हिंदी), or Gujarati (ગુજરાતી). I return only validated JSON actions — never raw code — and every turn supports Undo.",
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

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: "user",
      text: prompt,
    };

    setMessages((prev) => [...prev, userMsg]);
    setInput("");
    setIsSending(true);

    try {
      const response = await requestChatEdit({
        clipId: doc.clipId,
        message: prompt,
        editDoc: doc,
        currentFrame,
        totalFrames,
      });

      let appliedActions: EditAction[] = [];

      if (response.actions.length > 0) {
        // Apply all validated actions atomically inside ONE undoable history snapshot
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
          source: response.source,
        },
      ]);

      if (response.rejectedCount > 0) {
        toast.warning(
          `Skipped ${response.rejectedCount} invalid action${response.rejectedCount > 1 ? "s" : ""}`,
          "Only schema-validated actions were applied."
        );
      }
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: `e-${Date.now()}`,
          role: "assistant",
          text: "Could not apply that edit right now. Please try rephrasing.",
        },
      ]);
      toast.error("Chat edit failed", "Unable to reach the editing assistant.");
    } finally {
      setIsSending(false);
    }
  };

  return (
    <div className="flex h-full min-h-0 flex-col">
      {/* Message stream */}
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
                  "max-w-[86%] space-y-2 rounded-[14px] px-3.5 py-2.5 text-xs leading-relaxed",
                  msg.role === "assistant"
                    ? "border border-rc-border bg-rc-bg/80 text-rc-text"
                    : "bg-rc-gradient text-white shadow-[var(--shadow-rc-sm)]"
                )}
              >
                <p>{msg.text}</p>

                {/* Applied JSON action pills */}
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

                {/* Direct one-click Undo on the latest AI edit */}
                {isLatestAssistantWithActions && pastCount > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      undo();
                      toast({
                        title: "Edit undone",
                        description: "Reverted the last chat assistant change.",
                      });
                    }}
                    className="inline-flex items-center gap-1 rounded-[8px] border border-white/12 bg-rc-surface px-2 py-1 text-[10px] font-medium text-rc-muted transition-colors hover:border-white/25 hover:text-rc-text rc-focus-ring"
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
            <span className="flex h-7 w-7 items-center justify-center rounded-full border border-[#FF7A45]/40 bg-[#FF7A45]/12 text-[#FF8866]">
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            </span>
            <span>Planning validated edit actions…</span>
          </div>
        )}
      </div>

      {/* Multilingual prompt chips */}
      <div className="mt-3 flex flex-wrap gap-1.5 border-t border-rc-border pt-3">
        {MULTILINGUAL_PROMPTS.map((q) => (
          <button
            key={q}
            type="button"
            disabled={isSending}
            onClick={() => void handleSend(q)}
            className="rounded-full border border-rc-border bg-rc-bg/70 px-2.5 py-1 text-[11px] text-rc-muted transition-colors hover:border-[#FF7A45]/50 hover:text-rc-text disabled:opacity-45 rc-focus-ring"
          >
            {q}
          </button>
        ))}
      </div>

      {/* Input form */}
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
          className="h-10 min-w-0 flex-1 rounded-[12px] border border-rc-border bg-rc-bg px-3.5 text-xs text-rc-text placeholder:text-rc-muted outline-none transition-colors focus:border-[#FF7A45] disabled:opacity-50"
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
