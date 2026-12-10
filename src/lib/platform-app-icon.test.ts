import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { createSchoolOSAppIcon } from "./platform-app-icon";

describe("createSchoolOSAppIcon", () => {
  it("creates a circular logo on a transparent background", async () => {
    const source = Buffer.from(
      '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="10"><rect width="20" height="10" fill="#ffffff"/></svg>',
    );

    const icon = await createSchoolOSAppIcon(source, 100, "any");
    const { data, info } = await sharp(icon).raw().toBuffer({ resolveWithObject: true });

    expect(info).toMatchObject({ width: 100, height: 100, channels: 4 });
    expect([...data.subarray(0, 4)]).toEqual([0, 0, 0, 0]);
    expect([...data.subarray((50 * 100 + 50) * 4, (50 * 100 + 50) * 4 + 4)]).toEqual([255, 255, 255, 255]);
  });

  it("recolors orange logo accents to navy", async () => {
    const source = Buffer.from(
      '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="10"><rect width="20" height="10" fill="#ffffff"/><rect x="8" width="4" height="10" fill="#f38020"/></svg>',
    );

    const icon = await createSchoolOSAppIcon(source, 100, "any");
    const { data } = await sharp(icon).raw().toBuffer({ resolveWithObject: true });

    expect([...data.subarray((50 * 100 + 50) * 4, (50 * 100 + 50) * 4 + 4)]).toEqual([8, 47, 87, 255]);
  });

  it("keeps the circular maskable logo inside the central safe area", async () => {
    const source = Buffer.from(
      '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><rect width="10" height="10" fill="#ffffff"/></svg>',
    );

    const icon = await createSchoolOSAppIcon(source, 100, "maskable");
    const { data } = await sharp(icon).raw().toBuffer({ resolveWithObject: true });

    expect([...data.subarray(0, 4)]).toEqual([0, 0, 0, 0]);
    expect([...data.subarray((50 * 100 + 50) * 4, (50 * 100 + 50) * 4 + 4)]).toEqual([255, 255, 255, 255]);
  });
});
