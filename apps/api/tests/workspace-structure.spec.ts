import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * ADR-010: the repository must be a pnpm workspace with these paths present
 * before the fronts start writing code (architecture.md § "Where everything lives").
 */

const root = resolve(import.meta.dirname, "../../..");

function exists(relative: string) {
  return existsSync(resolve(root, relative));
}

describe("ADR-010 workspace layout", () => {
  it("apps/game exists", () => expect(exists("apps/game")).toBe(true));
  it("apps/api exists", () => expect(exists("apps/api")).toBe(true));
  it("packages/engines exists", () => expect(exists("packages/engines")).toBe(true));
  it("packages/llm exists", () => expect(exists("packages/llm")).toBe(true));
  it("packages/contracts exists", () => expect(exists("packages/contracts")).toBe(true));
  it("pnpm-workspace.yaml declares apps/* and packages/*", () => {
    expect(exists("pnpm-workspace.yaml"), "pnpm-workspace.yaml must exist").toBe(true);
    const content = readFileSync(resolve(root, "pnpm-workspace.yaml"), "utf8");
    expect(content).toContain("apps/*");
    expect(content).toContain("packages/*");
  });
});
