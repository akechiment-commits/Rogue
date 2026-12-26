import { describe, it, expect } from "vitest";
import { getDungeonTypes, isDebugResumeBlocked } from "../dungeonTypes.js";

describe("getDungeonTypes", () => {
  it("本番相当（isDev=false）ではdebugを含まない", () => {
    const ids = getDungeonTypes(false).map(dt => dt.id);
    expect(ids).toEqual(["tutorial", "beginner", "intermediate", "advanced", "legend"]);
    expect(ids).not.toContain("debug");
  });
  it("開発時（isDev=true）ではdebugを含む", () => {
    const ids = getDungeonTypes(true).map(dt => dt.id);
    expect(ids).toContain("debug");
    expect(ids[ids.length - 1]).toBe("debug");
  });
});

describe("isDebugResumeBlocked", () => {
  it("本番でdebugセーブ再開を弾く", () => {
    expect(isDebugResumeBlocked(false, "debug")).toBe(true);
  });
  it("開発時はdebug再開を許す", () => {
    expect(isDebugResumeBlocked(true, "debug")).toBe(false);
  });
  it("本番でも通常ダンジョン再開は許す", () => {
    expect(isDebugResumeBlocked(false, "beginner")).toBe(false);
    expect(isDebugResumeBlocked(false, undefined)).toBe(false);
  });
});
