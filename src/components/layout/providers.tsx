"use client";

import * as React from "react";
import { MotionConfig } from "framer-motion";
import { Toaster } from "@/components/ui/toast";
import { useAuthStore } from "@/stores/auth-store";

export function Providers({ children }: { children: React.ReactNode }) {
  const initAuthListener = useAuthStore((s) => s.initAuthListener);

  React.useEffect(() => {
    const unsubscribe = initAuthListener();
    return unsubscribe;
  }, [initAuthListener]);

  return (
    <MotionConfig reducedMotion="user">
      {children}
      <Toaster />
    </MotionConfig>
  );
}
