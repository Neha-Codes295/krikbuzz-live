// Chat safety: a rate limit and rule-based moderation (LLM check comes later).
const BLOCKED = [
  /\b(fuck\w*|shit\w*|bitch\w*|bastard|asshole|idiot|moron|chutiya\w*|madarchod|bhenchod|bhosdi\w*)\b/i,
  /\b(kill|hurt|shoot)\s+(you|u|yourself|him|her|them)\b/i,
  /(https?:\/\/|www\.)\S+/i,
];
export const isAbusive = (text: string) => BLOCKED.some((rule) => rule.test(text));

const sent = new Map<number, number[]>();

/** 0 if allowed, otherwise seconds to wait. 5 messages per rolling 10 seconds. */
export function waitSeconds(userId: number, now = Date.now()): number {
  const recent = (sent.get(userId) ?? []).filter((t) => now - t < 10_000);
  if (recent.length >= 5) return Math.ceil((recent[0] + 10_000 - now) / 1000);
  sent.set(userId, [...recent, now]);
  return 0;
}
