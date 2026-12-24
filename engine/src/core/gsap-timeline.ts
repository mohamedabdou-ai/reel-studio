import { gsap } from "gsap";
import { useGsapTimeline as useRemotionGsapTimeline } from "@remotion/gsap";

/**
 * GSAP for scenes: one timeline that the Remotion frame moves. `dependencies` are compared by value, because a project scene receives a new
 * `values` object on every frame. Pass every value the timeline or its elements depend on, and it is rebuilt only when one of them changes.
 */
export const useGsapTimeline: typeof useRemotionGsapTimeline = (build, { dependencies = [] } = {}) => {
  // By default GSAP moves an element in 3D while it travels, and parallel render tabs then draw its edges differently.
  gsap.config({ force3D: false });
  return useRemotionGsapTimeline(build, { dependencies: [JSON.stringify(dependencies)] });
};
