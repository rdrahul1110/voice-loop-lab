// Server-only Groq calls. The API key never leaves this module's callers.
export type VoiceResult = { ok: true; text: string } | { ok: false; error: string };
export type ChatMessage = { role: "user" | "assistant"; content: string };

const GROQ_BASE = "https://api.groq.com/openai/v1";
export const WHISPER_MODEL = "whisper-large-v3-turbo";
export const CHAT_MODEL = "openai/gpt-oss-20b";
export const SYSTEM_PROMPT =
  "You are a motor insurance claims assistant. Keep replies under 25 words. Ask one question at a time.";

const NO_KEY = "GROQ_API_KEY is not set on the server.";

function describe(e: unknown): string {
  return e instanceof Error ? `${e.name}: ${e.message}` : String(e);
}

export async function transcribeAudio(audio: File, apiKey: string | undefined): Promise<VoiceResult> {
  if (!apiKey) return { ok: false, error: NO_KEY };
  try {
    const form = new FormData();
    form.append("file", audio, audio.name || "audio.webm");
    form.append("model", WHISPER_MODEL);
    form.append("response_format", "json");
    const res = await fetch(`${GROQ_BASE}/audio/transcriptions`, {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}` },
      body: form,
    });
    const body = await res.text();
    if (!res.ok) {
      return { ok: false, error: `transcribe: Groq HTTP ${res.status} ${res.statusText}\n${body}` };
    }
    const json = JSON.parse(body) as { text?: unknown };
    if (typeof json.text !== "string") {
      return { ok: false, error: `transcribe: unexpected Groq response\n${body}` };
    }
    return { ok: true, text: json.text };
  } catch (e) {
    return { ok: false, error: `transcribe: ${describe(e)}` };
  }
}

export async function chatReply(messages: ChatMessage[], apiKey: string | undefined): Promise<VoiceResult> {
  if (!apiKey) return { ok: false, error: NO_KEY };
  try {
    const res = await fetch(`${GROQ_BASE}/chat/completions`, {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: CHAT_MODEL,
        reasoning_effort: "low",
        messages: [{ role: "system", content: SYSTEM_PROMPT }, ...messages],
      }),
    });
    const body = await res.text();
    if (!res.ok) {
      return { ok: false, error: `reply: Groq HTTP ${res.status} ${res.statusText}\n${body}` };
    }
    const json = JSON.parse(body) as { choices?: { message?: { content?: unknown } }[] };
    const content = json.choices?.[0]?.message?.content;
    if (typeof content !== "string") {
      return { ok: false, error: `reply: unexpected Groq response\n${body}` };
    }
    return { ok: true, text: content };
  } catch (e) {
    return { ok: false, error: `reply: ${describe(e)}` };
  }
}
