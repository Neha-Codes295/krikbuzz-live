// Ask the match: type a question or tap an example.
import { useState, type FormEvent } from "react";

const EXAMPLES = ["Who is the top scorer?", "What is the score?", "How many sixes?"];

export function Ask() {
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState("");

  async function ask(q: string) {
    setQuestion(q);
    setAnswer("Checking the match data…");
    try {
      const res = await fetch("/api/matches/demo/ask", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: q }),
      });
      const data = await res.json();
      setAnswer(data.answer ?? data.error);
    } catch {
      setAnswer("Could not get an answer. Try again.");
    }
  }

  // Browser speech recognition; the button is hidden where it is not supported.
  const Speech = (window as any).SpeechRecognition ?? (window as any).webkitSpeechRecognition;
  function listen() {
    const rec = new Speech();
    rec.lang = "en-IN";
    rec.onresult = (e: any) => ask(e.results[0][0].transcript);
    rec.onerror = () => setAnswer("Could not hear you. Type your question instead.");
    rec.start();
    setAnswer("Listening…");
  }

  return (
    <>
      <h2>Ask the match</h2>
      <p>{EXAMPLES.map((q) => <button key={q} onClick={() => ask(q)}>{q}</button>)}</p>
      <form onSubmit={(e: FormEvent) => { e.preventDefault(); ask(question); }}>
        <label>Question<input value={question} onChange={(e) => setQuestion(e.target.value)} maxLength={200} required /></label>
        <button type="submit">Ask</button>
        {Speech && <button type="button" onClick={listen}>Ask by voice</button>}
      </form>
      <p role="status">{answer}</p>
    </>
  );
}
