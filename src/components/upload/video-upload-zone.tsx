"use client";

import * as React from "react";
import { Film, Sparkles, UploadCloud } from "lucide-react";
import { Button, Card, ProgressBar, toast } from "@/components/ui";
import { formatFileSize } from "@/lib/format";
import { useProjectStore } from "@/stores/project-store";
import { cn } from "@/lib/cn";

export function VideoUploadZone() {
  const inputRef = React.useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = React.useState(false);
  const [processingId, setProcessingId] = React.useState<string | null>(null);
  const [progress, setProgress] = React.useState(0);
  const [statusText, setStatusText] = React.useState("Ready to upload");

  const addUploadedProject = useProjectStore((s) => s.addUploadedProject);
  const updateProjectProgress = useProjectStore((s) => s.updateProjectProgress);

  const handleFile = React.useCallback(
    (file: File | undefined) => {
      if (!file) return;
      if (!file.type.startsWith("video/")) {
        toast.error("Unsupported file type", "Please select an MP4, MOV, or WebM video file.");
        return;
      }

      const objectUrl = URL.createObjectURL(file);
      const probe = document.createElement("video");
      probe.preload = "metadata";
      probe.src = objectUrl;

      const startPipeline = (durationSec: number) => {
        const project = addUploadedProject(file, objectUrl, durationSec);
        setProcessingId(project.id);
        setProgress(18);
        setStatusText(`Analyzing ${file.name} (${formatFileSize(file.size)})…`);

        const toastId = toast.loading(
          "Processing source video",
          "Detecting high-retention hooks and speaker framing…"
        );

        const steps = [
          { pct: 46, delay: 750, text: "Transcribing dialogue & scoring hooks…" },
          { pct: 78, delay: 1600, text: "Auto-framing active speakers to 9:16…" },
          { pct: 100, delay: 2450, text: "Generated 3 vertical reels ready to edit" },
        ];

        steps.forEach((step) => {
          setTimeout(() => {
            setProgress(step.pct);
            setStatusText(step.text);
            const done = step.pct >= 100;
            updateProjectProgress(project.id, step.pct, done ? "ready" : "analyzing");
            if (done) {
              setProcessingId(null);
              toast.update(toastId, {
                title: "3 Reels Generated",
                description: `"${project.title}" is ready in your workspace.`,
                variant: "success",
                durationMs: 4500,
              });
            }
          }, step.delay);
        });
      };

      probe.onloadedmetadata = () => startPipeline(probe.duration || 640);
      probe.onerror = () => startPipeline(640);
    },
    [addUploadedProject, updateProjectProgress]
  );

  return (
    <Card
      id="upload"
      variant="glass"
      padding="lg"
      onDragOver={(e) => {
        e.preventDefault();
        setIsDragging(true);
      }}
      onDragLeave={() => setIsDragging(false)}
      onDrop={(e) => {
        e.preventDefault();
        setIsDragging(false);
        handleFile(e.dataTransfer.files[0]);
      }}
      className={cn(
        "relative transition-all duration-200 border-dashed",
        isDragging
          ? "border-[#FF7A45] bg-[#FF7A45]/[0.07] shadow-[var(--shadow-rc-glow)] scale-[1.01]"
          : "border-white/15 hover:border-white/25"
      )}
    >
      <input
        ref={inputRef}
        type="file"
        accept="video/*"
        className="hidden"
        onChange={(e) => {
          handleFile(e.target.files?.[0]);
          e.target.value = "";
        }}
      />

      <div className="flex flex-col items-center text-center">
        <div
          className={cn(
            "flex h-16 w-16 items-center justify-center rounded-[20px] border border-white/10 bg-rc-raised shadow-[var(--shadow-rc-md)] transition-transform duration-200",
            isDragging && "scale-110 border-[#FF7A45]/50 shadow-[var(--shadow-rc-glow)]"
          )}
        >
          <UploadCloud className="h-7 w-7 text-[#FF7A45]" aria-hidden="true" />
        </div>

        <h2 className="mt-6 font-heading text-xl font-semibold tracking-[-0.02em] text-rc-text sm:text-2xl">
          Drop your long video here
        </h2>
        <p className="mt-2 max-w-md text-sm leading-relaxed text-rc-muted">
          MP4, MOV, or WebM up to 2 hours. ReelCraft automatically isolates hook-worthy moments and crops speakers for 9:16 feeds.
        </p>

        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <Button
            variant="primary"
            size="lg"
            isLoading={processingId !== null}
            loadingText="Analyzing video…"
            leftIcon={<Film className="h-4 w-4" aria-hidden="true" />}
            onClick={() => inputRef.current?.click()}
          >
            Select Video File
          </Button>
          <Button
            variant="secondary"
            size="lg"
            disabled={processingId !== null}
            leftIcon={<Sparkles className="h-4 w-4 text-[#FF7A45]" aria-hidden="true" />}
            onClick={() => {
              const sample = new File([new Uint8Array(1024)], "keynote-demo-1080p.mp4", {
                type: "video/mp4",
              });
              handleFile(sample);
            }}
          >
            Try Sample Clip
          </Button>
        </div>

        {(processingId !== null || progress > 0) && (
          <div className="mt-8 w-full max-w-lg rounded-[12px] border border-rc-border bg-rc-bg/60 p-4 text-left">
            <ProgressBar
              value={progress}
              label={statusText}
              showValue
              variant={progress >= 100 ? "success" : "accent"}
              size="md"
              isLoading={processingId !== null && progress < 25}
            />
          </div>
        )}
      </div>
    </Card>
  );
}
