"use client";

import { useEffect } from "react";

const SECTION_IDS = ["about", "skills", "experience", "projects", "blogs", "contact"] as const;

function contentHeight(el: HTMLElement) {
  const style = getComputedStyle(el);
  const chrome =
    parseFloat(style.paddingTop) + parseFloat(style.paddingBottom) +
    parseFloat(style.borderTopWidth) + parseFloat(style.borderBottomWidth);
  return Math.max(0, Math.ceil(el.getBoundingClientRect().height - chrome));
}

function measureSections() {
  const root = document.documentElement;
  const sections = SECTION_IDS.map((id) => document.getElementById(id)).filter((el) => el !== null);
  root.setAttribute("data-cv", "measure");
  const heights = sections.map(contentHeight);
  root.removeAttribute("data-cv");
  sections.forEach((el, index) => root.style.setProperty(`--cv-${el.id}`, `${heights[index]}px`));
}

export function SectionSizeWarmup() {
  useEffect(() => {
    let width = window.innerWidth;
    let measured = false;
    let timer = 0;

    const measure = () => {
      measured = true;
      measureSections();
    };

    if (location.hash) {
      measure();
      const entry = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
      if (entry?.type === "navigate") {
        document.getElementById(location.hash.slice(1))?.scrollIntoView({ block: "start", behavior: "instant" });
      }
    } else {
      timer = window.setTimeout(measure, 800);
    }

    const onPointerDown = (event: PointerEvent) => {
      if (measured || !(event.target instanceof Element)) return;
      if (event.target.closest('a[href^="#"], a[href^="/#"]')) measure();
    };
    const onResize = () => {
      if (window.innerWidth === width) return;
      width = window.innerWidth;
      window.clearTimeout(timer);
      timer = window.setTimeout(measure, 300);
    };

    const onImage = (event: Event) => {
      if (event.target instanceof HTMLImageElement) measure();
    };

    document.addEventListener("pointerdown", onPointerDown, { capture: true, passive: true });
    window.addEventListener("resize", onResize, { passive: true });
    window.addEventListener("load", measure);
    document.addEventListener("load", onImage, true);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("pointerdown", onPointerDown, { capture: true });
      window.removeEventListener("resize", onResize);
      window.removeEventListener("load", measure);
      document.removeEventListener("load", onImage, true);
    };
  }, []);

  return null;
}
