import { describe, expect, it } from "vitest";
import { computeTimings } from "@/lib/timings";

describe("computeTimings", () => {
  it("reports the gaps between release, transcript, reply and speech start", () => {
    expect(
      computeTimings({ release: 1000, transcript: 1300, reply: 1750, speechStart: 1800 }),
    ).toEqual({ transcription: 300, llm: 450, speechStart: 50, total: 800 });
  });

  it("leaves later gaps empty until their timestamps exist", () => {
    expect(computeTimings({ release: 1000, transcript: 1300 })).toEqual({
      transcription: 300,
      llm: null,
      speechStart: null,
      total: null,
    });
  });
});
