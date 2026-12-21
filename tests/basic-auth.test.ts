import { describe, expect, it } from "vitest";
import { isAuthorized } from "@/lib/basic-auth";

const basic = (credentials: string) => `Basic ${Buffer.from(credentials).toString("base64")}`;

describe("isAuthorized", () => {
  it("accepts the right password with any user name", () => {
    expect(isAuthorized(basic("me:s3cret"), "s3cret")).toBe(true);
    expect(isAuthorized(basic(":s3cret"), "s3cret")).toBe(true);
  });

  it("accepts a password that contains a colon", () => {
    expect(isAuthorized(basic("me:a:b"), "a:b")).toBe(true);
  });

  it.each([
    ["a wrong password", basic("me:nope")],
    ["no header", null],
    ["another scheme", "Bearer s3cret"],
    ["no colon", basic("s3cret")],
  ])("rejects %s", (_, header) => {
    expect(isAuthorized(header, "s3cret")).toBe(false);
  });
});
