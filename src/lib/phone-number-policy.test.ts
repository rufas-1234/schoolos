import { describe, expect, it } from "vitest";
import { isUnchangedInvalidPhoneNumber, optionalPhoneField } from "./phone-number-policy";

describe("optionalPhoneField", () => {
  it("accepts a blank optional phone number", () => {
    expect(optionalPhoneField.safeParse("").success).toBe(true);
    expect(optionalPhoneField.safeParse("   ").data).toBe("");
  });

  it("still rejects a newly entered invalid phone number", () => {
    expect(optionalPhoneField.safeParse("not a phone number").success).toBe(false);
  });
});

describe("isUnchangedInvalidPhoneNumber", () => {
  it("recognizes an unchanged legacy value so optional student edits can preserve it", () => {
    expect(isUnchangedInvalidPhoneNumber("not a phone number", "not a phone number")).toBe(true);
  });

  it("does not bypass validation when the value changed or the existing value is valid", () => {
    expect(isUnchangedInvalidPhoneNumber("new invalid value", "old invalid value")).toBe(false);
    expect(isUnchangedInvalidPhoneNumber("+12025550123", "+12025550123")).toBe(false);
  });
});
