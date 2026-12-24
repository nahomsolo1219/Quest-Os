"use client";

import { useEffect, useRef, useState } from "react";
import styles from "@/app/(public)/home.module.css";

/** Fades its content up once, the first time it scrolls into view. Honors reduced motion (handled in the CSS). */
export function Reveal({ children, className = "", index = 0, as: Tag = "div" }: { children: React.ReactNode; className?: string; index?: number; as?: "div" | "li" | "section" }) {
  const ref = useRef<HTMLElement | null>(null);
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") { setShown(true); return; }
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) { setShown(true); io.disconnect(); }
    }, { rootMargin: "0px 0px -8% 0px", threshold: 0.08 });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return (
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    <Tag ref={ref as any} className={`${styles.reveal} ${shown ? styles.shown : ""} ${className}`} style={{ "--i": index } as React.CSSProperties}>
      {children}
    </Tag>
  );
}
