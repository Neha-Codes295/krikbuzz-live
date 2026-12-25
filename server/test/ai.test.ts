// The AI must not be able to state facts that are not in the data.
import { afterEach, describe, expect, it, vi } from "vitest";
import { answerFrom, REFUSAL } from "../src/ai/ask";
import { isFaithful, templateLine } from "../src/ai/commentary";
import { highlights, keepsFacts } from "../src/ai/summary";
import { nextBall } from "../src/live/simulator";

const ball = { ...nextBall("demo", null, () => 0), runsBat: 0 };
afterEach(() => vi.unstubAllGlobals());

describe("ai guardrails", () => {
  it("rejects invented numbers and events", () => {
    expect(isFaithful("He smashes a six!", ball)).toBe(false);
    expect(isFaithful("That takes him to 87.", ball)).toBe(false);
    expect(isFaithful(templateLine(ball), ball)).toBe(true);
  });
  it("rejects a summary that changes a number", () => {
    const facts = highlights([ball]);
    expect(keepsFacts(facts.text, facts)).toBe(true);
    expect(keepsFacts(`${facts.text} He made 99.`, facts)).toBe(false);
  });
  it("answers from data and refuses the rest", () => {
    expect(answerFrom([ball], "current_score")).toContain("0/0");
    expect(answerFrom([ball], "unsupported")).toBe(REFUSAL);
    expect(answerFrom([], "top_scorer")).toBe(REFUSAL);
    expect(answerFrom([ball], "player_runs", "Nobody")).toBe(REFUSAL);
  });
});
