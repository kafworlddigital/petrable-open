"use node";

import { v } from "convex/values";
import { action } from "./_generated/server";

/// Send a short m4a recording only to the configured free Groq account.
export const transcribe = action({
  args: { audioBase64: v.string() },
  returns: v.object({ text: v.string() }),
  handler: async (_ctx, { audioBase64 }) => {
    const key = process.env.GROQ_API_KEY?.trim();
    if (!key) {
      throw new Error("No transcription key set — add GROQ_API_KEY on the Convex deployment");
    }
    const bytes = Buffer.from(audioBase64, "base64");
    if (bytes.length < 1_000) return { text: "" };
    if (bytes.length > 10_000_000) throw new Error("Recording too large");
    const audio = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);

    const model = process.env.GROQ_WHISPER_MODEL?.trim();
    const form = new FormData();
    form.append("file", new Blob([audio], { type: "audio/m4a" }), "audio.m4a");
    form.append("model", model && !/deep[\s_-]*seek/i.test(model) ? model : "whisper-large-v3");
    const res = await fetch("https://api.groq.com/openai/v1/audio/transcriptions", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}` },
      body: form,
      redirect: "error",
      signal: AbortSignal.timeout(60_000),
    }).catch(() => null);
    if (!res) throw new Error("Could not reach Groq for transcription. Try again or type your prompt.");
    if (!res.ok) throw new Error(`Groq transcription failed (HTTP ${res.status}). Try typing your prompt.`);
    const data = await res.json().catch(() => null);
    if (typeof data?.text !== "string") throw new Error("Invalid transcription response from Groq");
    return { text: data.text.trim() };
  },
});
