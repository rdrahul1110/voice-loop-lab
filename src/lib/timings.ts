// Timestamps (ms, from performance.now()) taken in the browser during one turn.
export type TurnMarks = {
  release: number;
  transcript?: number;
  reply?: number;
  speechStart?: number;
};

export type TurnTimings = {
  transcription: number | null;
  llm: number | null;
  speechStart: number | null;
  total: number | null;
};

function gap(from: number | undefined, to: number | undefined): number | null {
  if (from === undefined || to === undefined) return null;
  return Math.round(to - from);
}

export function computeTimings(marks: TurnMarks): TurnTimings {
  return {
    transcription: gap(marks.release, marks.transcript),
    llm: gap(marks.transcript, marks.reply),
    speechStart: gap(marks.reply, marks.speechStart),
    total: gap(marks.release, marks.speechStart),
  };
}
