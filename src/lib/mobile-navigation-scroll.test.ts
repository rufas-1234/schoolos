import { describe, expect, it } from "vitest";
import { getMobileNavigationCollapsedState } from "./mobile-navigation-scroll";

describe("getMobileNavigationCollapsedState", () => {
  it("collapses after scrolling down and expands after scrolling up", () => {
    expect(getMobileNavigationCollapsedState(20, 32)).toBe(true);
    expect(getMobileNavigationCollapsedState(80, 68)).toBe(false);
  });

  it("waits for intentional movement and expands at the top", () => {
    expect(getMobileNavigationCollapsedState(20, 25)).toBeNull();
    expect(getMobileNavigationCollapsedState(4, 0)).toBe(false);
  });
});
