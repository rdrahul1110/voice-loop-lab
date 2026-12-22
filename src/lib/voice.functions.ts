import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { chatReply, transcribeAudio } from "./voice.server";

const MAX_AUDIO_BYTES = 25 * 1024 * 1024;

export const transcribe = createServerFn({ method: "POST" })
  .inputValidator((d) => {
    if (!(d instanceof FormData)) throw new Error("transcribe: expected form data");
    const audio = d.get("audio");
    if (!(audio instanceof File)) throw new Error("transcribe: missing audio file");
    if (audio.size === 0) throw new Error("transcribe: audio recording is empty");
    if (audio.size > MAX_AUDIO_BYTES) throw new Error("transcribe: audio is larger than 25 MB");
    return { audio };
  })
  .handler(async ({ data }) => transcribeAudio(data.audio, process.env["GROQ_API_KEY"]));

const replyInput = z.object({
  messages: z
    .array(z.object({ role: z.enum(["user", "assistant"]), content: z.string().min(1).max(4000) }))
    .min(1)
    .max(7),
});

export const reply = createServerFn({ method: "POST" })
  .inputValidator((d) => replyInput.parse(d))
  .handler(async ({ data }) => chatReply(data.messages, process.env["GROQ_API_KEY"]));
