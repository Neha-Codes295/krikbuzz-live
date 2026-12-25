// One small Gemini client. Returns null on any problem, so callers always have a fallback.
let pausedUntil = 0; // circuit breaker: after a failure, stop calling for a while

export async function llm(prompt: string, timeoutMs: number): Promise<string | null> {
  const key = process.env.GEMINI_API_KEY;
  if (!key || Date.now() < pausedUntil) return null;
  const model = process.env.GEMINI_MODEL ?? "gemini-3.5-flash-lite";
  try {
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }] }),
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) throw new Error(`Gemini HTTP ${res.status}`);
    const data: any = await res.json();
    return data.candidates?.[0]?.content?.parts?.map((p: any) => p.text ?? "").join("").trim() || null;
  } catch (err) {
    console.warn("LLM unavailable:", (err as Error).message);
    pausedUntil = Date.now() + 30_000;
    return null;
  }
}
