"use client";

import { createContext, useContext } from "react";
import type { Job } from "../lib/types";

export type HoverTarget = { job: Job; x: number; y: number } | null;

type HoverApi = {
  hoveredId: number | null;
  show: (job: Job, x: number, y: number) => void;
  hide: () => void;
};

export const HoverContext = createContext<HoverApi>({
  hoveredId: null,
  show: () => {},
  hide: () => {},
});

export const useHover = () => useContext(HoverContext);

/** Props that make an element show the cross-cluster job tooltip on hover/focus. */
export function useJobHoverProps(job: Job) {
  const { hoveredId, show, hide } = useHover();
  return {
    isHovered: hoveredId === job.id,
    props: {
      tabIndex: 0,
      "data-job": job.id,
      onMouseEnter: (e: React.MouseEvent) => show(job, e.clientX, e.clientY),
      onMouseMove: (e: React.MouseEvent) => show(job, e.clientX, e.clientY),
      onMouseLeave: hide,
      onFocus: (e: React.FocusEvent<HTMLElement>) => {
        const r = e.currentTarget.getBoundingClientRect();
        show(job, r.left + r.width / 2, r.bottom);
      },
      onBlur: hide,
    },
  };
}
