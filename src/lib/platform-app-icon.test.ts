import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { createSchoolOSAppIcon } from "./platform-app-icon";

describe("createSchoolOSAppIcon", () => {
  it("creates a square icon with the brand background", async () => {
    const source = Buffer.from(
      '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="10"><rect width="20" height="10" fill="#ffffff"/></svg>',
    );

    const icon = await createSchoolOSAppIcon(source, 100, "any");
    const { data, info } = await sharp(icon).raw().toBuffer({ resolveWithObject: true });

    expect(info).toMatchObject({ width: 100, height: 100, channels: 4 });
    expect([...data.subarray(0, 3)]).toEqual([243, 128, 32]);
    expect([...data.subarray((50 * 100 + 50) * 4, (50 * 100 + 50) * 4 + 3)]).toEqual([255, 255, 255]);
  });

  it("keeps maskable artwork inside the central safe area", async () => {
    const source = Buffer.from(
      '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><rect width="10" height="10" fill="#ffffff"/></svg>',
    );

    const icon = await createSchoolOSAppIcon(source, 100, "maskable");
    const { data } = await sharp(icon).raw().toBuffer({ resolveWithObject: true });

    expect([...data.subarray((20 * 100 + 20) * 4, (20 * 100 + 20) * 4 + 3)]).toEqual([243, 128, 32]);
    expect([...data.subarray((50 * 100 + 50) * 4, (50 * 100 + 50) * 4 + 3)]).toEqual([255, 255, 255]);
  });
});
