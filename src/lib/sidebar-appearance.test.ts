import { describe, expect, it } from "vitest";
import {
  sidebarColorClasses,
  sidebarColorOptions,
  sidebarColorSchema,
} from "./sidebar-appearance";

describe("sidebar appearance options", () => {
  it("accepts only supported presets and includes a plain white option", () => {
    expect(sidebarColorSchema.safeParse("blue").success).toBe(true);
    expect(sidebarColorSchema.safeParse("none").success).toBe(true);
    expect(sidebarColorSchema.safeParse("#ffffff").success).toBe(false);
    expect(sidebarColorOptions.find((option) => option.value === "none")?.swatch).toBe("#ffffff");
    expect(sidebarColorClasses.none.sidebar).toBe("border-slate-200 bg-white");
  });
});
