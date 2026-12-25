// Sign up and log in. The token is kept for predictions and chat (next phase).
import { useState, type FormEvent } from "react";

export const saved = () => {
  try { return JSON.parse(localStorage.getItem("session") ?? "null"); } catch { return null; }
};

export function Account() {
  const [session, setSession] = useState(saved);
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    try {
      const res = await fetch(`/api/auth/${mode}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(Object.fromEntries(new FormData(event.currentTarget))),
      });
      const data = await res.json();
      if (!res.ok) return setError(data.error ?? "Something went wrong. Try again.");
      localStorage.setItem("session", JSON.stringify(data));
      setSession(data);
    } catch {
      setError("Could not reach the server. Try again.");
    }
  }

  if (session) {
    return (
      <p className="account">
        Signed in as {session.user.name}{" "}
        <button onClick={() => { localStorage.removeItem("session"); setSession(null); }}>Log out</button>
      </p>
    );
  }
  return (
    <details className="account">
      <summary>Log in or sign up</summary>
      <form onSubmit={submit}>
        {mode === "signup" && <label>Name<input name="name" required maxLength={50} /></label>}
        <label>Email<input name="email" type="email" required /></label>
        <label>Password<input name="password" type="password" required minLength={6} /></label>
        {error && <p role="alert">{error}</p>}
        <button type="submit">{mode === "login" ? "Log in" : "Sign up"}</button>
        <button type="button" onClick={() => setMode(mode === "login" ? "signup" : "login")}>
          {mode === "login" ? "New here? Sign up" : "Have an account? Log in"}
        </button>
      </form>
    </details>
  );
}
