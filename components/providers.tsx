"use client";
import { ThemeProvider } from "next-themes";
import { MotionConfig } from "motion/react";
import { Toaster } from "./toast";

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
      {/* Springs everywhere are interruptible; people who prefer less motion get instant changes. */}
      <MotionConfig reducedMotion="user" transition={{ type: "spring", stiffness: 520, damping: 42, mass: 0.9 }}>
        {children}
        <Toaster />
      </MotionConfig>
    </ThemeProvider>
  );
}
