"use client";
import { useLayoutEffect, useRef } from "react";

export function ListLoading({ loading, label = "Carregando lista...", children }) {
  const ref = useRef(null);
  const height = useRef(128);
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    element.style.minHeight = loading ? `${height.current}px` : "";
    if (loading) return;
    const measure = () => { height.current = Math.max(128, element.getBoundingClientRect().height); };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [loading]);

  return <div ref={ref} aria-busy={Boolean(loading)} className="relative isolate min-h-32">
    <div inert={Boolean(loading)}>{children}</div>
    {loading && <div role="status" className="absolute inset-0 z-10 flex items-center justify-center rounded-b-2xl bg-white/85 backdrop-blur-[1px]">
      <span aria-hidden="true" className="size-9 rounded-full border-[3px] border-[#e8d9d4] border-t-[#9b6d64] motion-safe:animate-spin" />
      <span className="sr-only">{label}</span>
    </div>}
  </div>;
}
