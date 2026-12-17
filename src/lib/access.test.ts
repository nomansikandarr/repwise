import { describe, expect, it } from "vitest";
import { canWatchLesson, isDerivedFrom, isPathIn } from "./access";

describe("canWatchLesson", () => {
  it("lets anyone watch the free preview", () => {
    expect(canWatchLesson({ isPreview: true, isOwner: false, hasPurchase: false })).toBe(true);
  });

  it("lets the owning coach and buyers watch paid lessons, and nobody else", () => {
    expect(canWatchLesson({ isPreview: false, isOwner: true, hasPurchase: false })).toBe(true);
    expect(canWatchLesson({ isPreview: false, isOwner: false, hasPurchase: true })).toBe(true);
    expect(canWatchLesson({ isPreview: false, isOwner: false, hasPurchase: false })).toBe(false);
  });
});

describe("isPathIn", () => {
  const folder = "/lessons/3f1c";

  it("accepts files inside the expected folder", () => {
    expect(isPathIn("/lessons/3f1c/squat_Ab12.mp4", folder)).toBe(true);
    expect(isPathIn("/lessons/3f1c/squat_Ab12.mp4", `${folder}/`)).toBe(true);
  });

  it("rejects another program's folder, look-alike prefixes and path tricks", () => {
    expect(isPathIn("/lessons/9999/squat.mp4", folder)).toBe(false);
    expect(isPathIn("/lessons/3f1c-evil/squat.mp4", folder)).toBe(false);
    expect(isPathIn("/lessons/3f1c/", folder)).toBe(false);
    expect(isPathIn("/lessons/3f1c/../9999/squat.mp4", folder)).toBe(false);
    expect(isPathIn("/lessons/3f1c//x.mp4", folder)).toBe(false);
    expect(isPathIn("/lessons/3f1c/x.mp4?tr=w-1", folder)).toBe(false);
    expect(isPathIn("https://evil.example/lessons/3f1c/x.mp4", folder)).toBe(false);
  });
});

describe("isDerivedFrom", () => {
  const video = "https://ik.imagekit.io/demo/lessons/3f1c/squat.mp4";

  it("accepts the video and resources the player derives from it", () => {
    expect(isDerivedFrom(video, video)).toBe(true);
    expect(isDerivedFrom(`${video}/ik-master.m3u8?tr=sr-240_360_720`, video)).toBe(true);
    expect(isDerivedFrom(`${video}/ik-seek-thumbnail-track.vtt`, video)).toBe(true);
  });

  it("rejects other files and hosts", () => {
    expect(isDerivedFrom("https://ik.imagekit.io/demo/lessons/3f1c/other.mp4", video)).toBe(false);
    expect(isDerivedFrom("https://ik.imagekit.io/demo/lessons/3f1c/squat.mp4x", video)).toBe(false);
    expect(isDerivedFrom("https://evil.example/demo/lessons/3f1c/squat.mp4", video)).toBe(false);
    expect(isDerivedFrom("not a url", video)).toBe(false);
  });
});
