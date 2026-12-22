# Voice Loop Lab

Build a single-page voice loop test tool. Plain, no styling effort —
this is a diagnostic, not a product.

LAYOUT
- One large button in the centre, labelled "Hold to talk"
- Below it, a conversation log: alternating "You:" and "Agent:" lines
- Below that, a timings panel showing the last turn's breakdown in
  milliseconds: Transcription, LLM, Speech start, Total
- Keep a running list of all previous turn totals so I can see the spread

BEHAVIOUR
1. While the button is held down, record microphone audio using
   MediaRecorder (webm/opus).
2. On release, send the audio blob to a Supabase edge function called
   "transcribe".
3. That function posts the audio to Groq's Whisper endpoint
   (https://api.groq.com/openai/v1/audio/transcriptions, model
   whisper-large-v3-turbo) as multipart form data, using the
   GROQ_API_KEY secret. It returns the transcript text.
4. Send the transcript to a second edge function called "reply", which
   calls Groq's chat completions endpoint
   (https://api.groq.com/openai/v1/chat/completions) with a current Groq
   chat model. System prompt: "You are a motor insurance claims
   assistant. Keep replies under 25 words. Ask one question at a time."
   Pass the last 6 messages as conversation history.
5. Speak the reply using the browser's built-in
   window.speechSynthesis. Do not use any paid TTS service.

MEASUREMENT - this is the important part
Record a timestamp at: button release, transcript received, LLM reply
received, and the speechSynthesis "start" event. Display the gaps
between them. The timings panel is the main output of this tool.

CONSTRAINTS
- The Groq API key must only ever be used inside the edge functions.
  It must never appear in frontend code.
- No database, no auth, no routing. One page.
- Show any API error on screen in full rather than silently failing.

This project was built with [Lovable](https://lovable.dev).

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/eab61321-13dc-42b4-95a6-9fb6d48902c1).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```
