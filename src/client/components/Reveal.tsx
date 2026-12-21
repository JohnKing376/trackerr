import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { cn } from "@/lib/cn";

type From = "left" | "right" | "up" | "scale";

const hidden: Record<From, string> = {
  left: "-translate-x-10 opacity-0",
  right: "translate-x-10 opacity-0",
  up: "translate-y-8 opacity-0",
  scale: "scale-[0.96] opacity-0",
};

/**
 * Slides or fades its children in the first time they scroll into view.
 * Reduced-motion users see everything in place (see styles.css).
 */
export function Reveal({
  from = "up",
  delay = 0,
  className,
  children,
  as: As = "div",
}: {
  from?: From;
  delay?: number;
  className?: string;
  children: ReactNode;
  as?: "div" | "li" | "section";
}) {
  const ref = useRef<HTMLElement | null>(null);
  const [shown, setShown] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (typeof IntersectionObserver === "undefined" || matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setShown(true);
      return;
    }
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setShown(true);
          io.disconnect();
        }
      },
      { threshold: 0.15, rootMargin: "0px 0px -40px 0px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const style: CSSProperties = { transitionDelay: shown ? `${delay}ms` : "0ms" };
  return (
    <As
      ref={ref as never}
      style={style}
      className={cn("transition-[opacity,translate,scale] duration-700 ease-[cubic-bezier(.2,.7,.2,1)] will-change-transform", shown ? "translate-x-0 translate-y-0 scale-100 opacity-100" : hidden[from], className)}
    >
      {children}
    </As>
  );
}
