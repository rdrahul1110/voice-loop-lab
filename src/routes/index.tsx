import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useRef, useState, type PointerEvent } from "react";

import { computeTimings, type TurnMarks } from "@/lib/timings";
import { reply, transcribe } from "@/lib/voice.functions";

const TITLE = "Voice Loop Test";
const DESCRIPTION =
  "Diagnostic page that times a hold-to-talk voice turn: transcription, LLM reply and speech start.";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: TITLE },
      { name: "description", content: DESCRIPTION },
      { property: "og:title", content: TITLE },
      { property: "og:description", content: DESCRIPTION },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Index,
});

type Message = { role: "user" | "assistant"; content: string };
type Status = "idle" | "recording" | "transcribing" | "thinking" | "speaking";

const HISTORY_SIZE = 6;

function describeError(e: unknown): string {
  if (e instanceof Error) return e.stack ?? `${e.name}: ${e.message}`;
  return typeof e === "string" ? e : JSON.stringify(e, null, 2);
}

function ms(value: number | null): string {
  return value === null ? "—" : `${value} ms`;
}

function Index() {
  const transcribeFn = useServerFn(transcribe);
  const replyFn = useServerFn(reply);

  const [status, setStatus] = useState<Status>("idle");
  const [log, setLog] = useState<Message[]>([]);
  const [marks, setMarks] = useState<TurnMarks | null>(null);
  const [totals, setTotals] = useState<number[]>([]);
  const [errors, setErrors] = useState<string[]>([]);

  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const holdingRef = useRef(false);
  const historyRef = useRef<Message[]>([]);
  // Held so the browser does not drop the utterance before its events fire.
  const utteranceRef = useRef<SpeechSynthesisUtterance | null>(null);

  const busy = status === "transcribing" || status === "thinking";

  function fail(e: unknown) {
    setErrors((prev) => [...prev, describeError(e)]);
    setStatus("idle");
  }

  function addMessage(message: Message) {
    historyRef.current = [...historyRef.current, message];
    setLog(historyRef.current);
  }

  async function runTurn(blob: Blob, release: number) {
    const turn: TurnMarks = { release };
    setMarks({ ...turn });
    try {
      setStatus("transcribing");
      const form = new FormData();
      const ext = blob.type.includes("mp4") ? "mp4" : blob.type.includes("ogg") ? "ogg" : "webm";
      form.append("audio", blob, `audio.${ext}`);
      const heard = await transcribeFn({ data: form });
      turn.transcript = performance.now();
      setMarks({ ...turn });
      if (!heard.ok) return fail(heard.error);
      const text = heard.text.trim();
      if (!text) return fail("transcribe: Groq returned an empty transcript.");

      const history = historyRef.current.slice(-HISTORY_SIZE);
      addMessage({ role: "user", content: text });

      setStatus("thinking");
      const answer = await replyFn({
        data: { messages: [...history, { role: "user", content: text }] },
      });
      turn.reply = performance.now();
      setMarks({ ...turn });
      if (!answer.ok) return fail(answer.error);
      addMessage({ role: "assistant", content: answer.text });

      if (!("speechSynthesis" in window)) {
        return fail("speechSynthesis is not available in this browser.");
      }
      const utterance = new SpeechSynthesisUtterance(answer.text);
      utteranceRef.current = utterance;
      utterance.onstart = () => {
        turn.speechStart = performance.now();
        setMarks({ ...turn });
        const total = computeTimings(turn).total;
        if (total !== null) setTotals((prev) => [...prev, total]);
      };
      utterance.onend = () => setStatus((s) => (s === "speaking" ? "idle" : s));
      utterance.onerror = (event) => {
        if (event.error === "canceled" || event.error === "interrupted") return;
        fail(`speechSynthesis error: ${event.error}`);
      };
      setStatus("speaking");
      window.speechSynthesis.speak(utterance);
    } catch (e) {
      fail(e);
    }
  }

  async function startRecording(e: PointerEvent<HTMLButtonElement>) {
    if (busy || holdingRef.current) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    holdingRef.current = true;
    try {
      if ("speechSynthesis" in window) window.speechSynthesis.cancel();
      if (!streamRef.current) {
        streamRef.current = await navigator.mediaDevices.getUserMedia({ audio: true });
        // The permission prompt can outlast the press.
        if (!holdingRef.current) return;
      }
      const preferred = "audio/webm;codecs=opus";
      const recorder = MediaRecorder.isTypeSupported(preferred)
        ? new MediaRecorder(streamRef.current, { mimeType: preferred })
        : new MediaRecorder(streamRef.current);
      const chunks: Blob[] = [];
      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) chunks.push(event.data);
      };
      recorder.onerror = (event) => fail(`MediaRecorder error: ${describeError(event)}`);
      recorderRef.current = recorder;
      recorder.start();
      setStatus("recording");
      // Stash chunks on the recorder's stop handler at release time.
      recorder.onstop = () => {
        const release = releaseRef.current;
        void runTurn(new Blob(chunks, { type: recorder.mimeType }), release);
      };
    } catch (err) {
      holdingRef.current = false;
      fail(err);
    }
  }

  const releaseRef = useRef(0);

  function stopRecording() {
    if (!holdingRef.current) return;
    holdingRef.current = false;
    releaseRef.current = performance.now();
    const recorder = recorderRef.current;
    recorderRef.current = null;
    if (recorder && recorder.state === "recording") {
      recorder.stop();
    } else {
      setStatus("idle");
    }
  }

  const timings = marks ? computeTimings(marks) : null;
  const sorted = [...totals].sort((a, b) => a - b);
  const min = sorted[0];
  const max = sorted[sorted.length - 1];
  const median = sorted[Math.floor(sorted.length / 2)];

  return (
    <main className="mx-auto flex min-h-screen max-w-2xl flex-col gap-6 p-6 font-mono text-sm">
      <h1 className="text-base font-bold">{TITLE}</h1>

      <div className="flex flex-col items-center gap-2">
        <button
          type="button"
          disabled={busy}
          onPointerDown={(e) => void startRecording(e)}
          onPointerUp={stopRecording}
          onPointerCancel={stopRecording}
          onContextMenu={(e) => e.preventDefault()}
          className="h-40 w-full touch-none rounded-md border-2 border-foreground bg-secondary text-2xl font-bold select-none disabled:opacity-50 data-[recording=true]:bg-destructive data-[recording=true]:text-destructive-foreground"
          data-recording={status === "recording"}
        >
          Hold to talk
        </button>
        <p data-testid="status">Status: {status}</p>
      </div>

      {errors.length > 0 && (
        <section className="border-2 border-destructive p-3" role="alert">
          <div className="flex items-center justify-between">
            <h2 className="font-bold text-destructive">Errors</h2>
            <button type="button" className="underline" onClick={() => setErrors([])}>
              clear
            </button>
          </div>
          {errors.map((error, i) => (
            <pre key={i} className="mt-2 break-words whitespace-pre-wrap">
              {error}
            </pre>
          ))}
        </section>
      )}

      <section className="border border-border p-3">
        <h2 className="font-bold">Conversation</h2>
        {log.length === 0 && <p className="text-muted-foreground">Nothing yet.</p>}
        {log.map((message, i) => (
          <p key={i} className="mt-1 whitespace-pre-wrap">
            <strong>{message.role === "user" ? "You:" : "Agent:"}</strong> {message.content}
          </p>
        ))}
      </section>

      <section className="border-2 border-foreground p-3">
        <h2 className="font-bold">Last turn timings</h2>
        <table className="mt-2 w-full text-lg">
          <tbody>
            <tr>
              <td>Transcription</td>
              <td className="text-right">{ms(timings?.transcription ?? null)}</td>
            </tr>
            <tr>
              <td>LLM</td>
              <td className="text-right">{ms(timings?.llm ?? null)}</td>
            </tr>
            <tr>
              <td>Speech start</td>
              <td className="text-right">{ms(timings?.speechStart ?? null)}</td>
            </tr>
            <tr className="border-t border-foreground font-bold">
              <td>Total</td>
              <td className="text-right">{ms(timings?.total ?? null)}</td>
            </tr>
          </tbody>
        </table>
        <p className="mt-2 text-xs text-muted-foreground">
          Transcription = release → transcript received. LLM = transcript → reply received. Speech
          start = reply → speechSynthesis "start". Total = release → speech start.
        </p>
      </section>

      <section className="border border-border p-3">
        <h2 className="font-bold">All turn totals ({totals.length})</h2>
        {totals.length === 0 ? (
          <p className="text-muted-foreground">No completed turns yet.</p>
        ) : (
          <>
            <p className="mt-1">
              min {min} ms · median {median} ms · max {max} ms
            </p>
            <ol className="mt-1 list-inside list-decimal">
              {totals.map((total, i) => (
                <li key={i}>{total} ms</li>
              ))}
            </ol>
          </>
        )}
      </section>
    </main>
  );
}
