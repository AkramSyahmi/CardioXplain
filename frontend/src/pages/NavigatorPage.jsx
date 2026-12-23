// UC-700 Use Care Navigator (Figure 3.33). The chat lives only in this page; nothing is stored.
import { useEffect, useRef, useState } from "react";
import Markdown from "react-markdown";
import { Link } from "react-router";
import { apiRequest } from "../api.js";
import Icon from "../components/Icon.jsx";
import PageHeader from "../components/PageHeader.jsx";
import { formatDate } from "../format.js";
import "./NavigatorPage.css";

const GREETING =
  "Hello! I'm your CardioXplain Care Navigator, an AI assistant. I can explain heart health, risk factors " +
  "and the main factors in your latest result. How can I help you today?";

// Only questions the AI can answer from what POST /navigator gives it: the category and the top 3 factors.
const ABOUT_RESULT = ["Which factors affected my result?", "What should I ask my doctor?"];
const GENERAL = [
  "What is cardiovascular disease?",
  "What are the main risk factors?",
  "How do I lower my blood pressure?",
  "How often should I check my heart health?",
];

const MAX_QUESTION = 1000; // same limit as the backend
const SPEAKER = { user: "You", assistant: "Navigator", error: "No answer" };
// LLM replies may use **bold** and lists; only these elements are shown, never raw HTML.
const REPLY_ELEMENTS = ["p", "strong", "em", "ul", "ol", "li", "h1", "h2", "h3", "h4"];
// A heading inside a reply becomes a bold line, so it does not mix with the page's own headings.
const BoldLine = ({ children }) => <p><strong>{children}</strong></p>;
const REPLY_COMPONENTS = { h1: BoldLine, h2: BoldLine, h3: BoldLine, h4: BoldLine };

export default function NavigatorPage() {
  // role: "user" | "assistant" | "error" (error lines are shown but never sent back to the LLM)
  const [messages, setMessages] = useState([]);
  const [question, setQuestion] = useState("");
  const [busy, setBusy] = useState(false);
  const [latest, setLatest] = useState(); // undefined: not known, null: no assessment yet
  const log = useRef(null);
  const scrolledTo = useRef(0);

  useEffect(() => {
    apiRequest("/history").then(({ predictions }) => setLatest(predictions[0] ?? null)).catch(() => {});
  }, []);

  // Bring the newest question to the top of the chat, so its answer is read from the first line.
  // If the user scrolled away while waiting for the answer, leave them there.
  useEffect(() => {
    const box = log.current;
    const question = [...box.querySelectorAll(".msg-user")].at(-1);
    if (!question || (!busy && Math.abs(box.scrollTop - scrolledTo.current) > 40)) return;
    box.scrollTop += question.getBoundingClientRect().top - box.getBoundingClientRect().top;
    scrolledTo.current = box.scrollTop;
  }, [messages, busy]);

  async function send(text) {
    const message = text.trim();
    if (!message || busy) return;
    // Leave out errors and the questions they belong to: those go back into the box to be sent again.
    const history = messages.filter((m, i) => m.role !== "error" && messages[i + 1]?.role !== "error").map(({ role, content }) => ({ role, content }));
    setMessages((current) => [...current, { role: "user", content: message }]);
    setQuestion("");
    setBusy(true);
    try {
      const data = await apiRequest("/navigator", { method: "POST", body: { message, history } });
      setMessages((current) => [...current, { role: "assistant", content: data.reply }]);
    } catch (err) {
      setMessages((current) => [...current, { role: "error", content: err.message }]);
      setQuestion((typed) => typed || message);
    } finally {
      setBusy(false);
    }
  }

  function submit(event) {
    event.preventDefault();
    send(question);
  }

  // Enter sends, Shift+Enter starts a new line. isComposing: Enter is still picking a word (e.g. Chinese input).
  function onKeyDown(event) {
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) submit(event);
  }

  const suggested = latest === null ? GENERAL : [...ABOUT_RESULT, ...GENERAL];

  return (
    <>
      <PageHeader icon="chat" title="Care Navigator" lead="Ask questions about your heart health and your results.">
        <span className="chip"><strong>Educational only, not medical advice.</strong></span>
      </PageHeader>

      <div className="chat-layout">
        <section className="card chat" aria-labelledby="chat-heading">
          <div className="chat-head">
            <h2 id="chat-heading">Health chat</h2>
            {latest && <span className="chip">Using your latest result, {formatDate(latest.prediction_date)}</span>}
          </div>
          <div className="chat-log" ref={log} role="log" aria-label="Conversation" tabIndex={0}>
            <ol className="messages">
              <li className="msg msg-assistant">
                <strong>Navigator:</strong> {GREETING}
              </li>
              <li className="chat-facts">
                {latest === null ? (
                  <p>You have no result yet, so I can only answer general questions.{" "}
                    <Link to="/assessment">Start an assessment</Link></p>
                ) : (
                  <>
                    <p><b>I can see:</b> the risk category of your latest result and the three factors that affected it most.</p>
                    <p><b>I cannot see:</b> your exact score, older results, What-If results or Health Action Plan.</p>
                  </>
                )}
                <p><b>Not saved:</b> this chat clears when you leave or refresh the page.</p>
              </li>
              {messages.map((m, i) => (
                <li key={i} className={`msg msg-${m.role}`}>
                  <strong>{SPEAKER[m.role]}:</strong>{" "}
                  {m.role === "error" ? <span role="alert">{m.content}</span>
                    : m.role === "assistant" ? <Markdown allowedElements={REPLY_ELEMENTS} components={REPLY_COMPONENTS} unwrapDisallowed>{m.content}</Markdown>
                    : m.content}
                </li>
              ))}
              {busy && <li className="msg msg-assistant msg-busy">Preparing an answer...</li>}
            </ol>
          </div>

          <form className="ask" onSubmit={submit}>
            <label htmlFor="question" className="visually-hidden">Your question</label>
            <textarea id="question" rows={1} value={question} onChange={(e) => setQuestion(e.target.value)}
              onKeyDown={onKeyDown} maxLength={MAX_QUESTION} aria-describedby="chat-note"
              placeholder="Ask about heart health or your result..." />
            <button type="submit" disabled={busy}>Send</button>
          </form>
          <p id="chat-note" className="help chat-note">
            {question.length >= MAX_QUESTION - 100 && <b>{question.length} of {MAX_QUESTION} characters used. </b>}
            AI answers can be wrong. Your result is an estimate, not a diagnosis or a forecast for future years.
          </p>
        </section>

        <section className="chat-side" aria-labelledby="suggest-heading">
          <h2 id="suggest-heading">Suggested questions</h2>
          <ul className="suggestions" aria-label="Suggested questions">
            {suggested.map((text) => (
              <li key={text}>
                <button type="button" onClick={() => send(text)} disabled={busy}>{text}</button>
              </li>
            ))}
          </ul>
          <p className="emergency">
            <Icon name="alert" size={20} />
            <span><b>Chest pain or trouble breathing?</b> Do not wait for an answer here. Call{" "}
              <b>999</b> in Malaysia, or your local emergency number.</span>
          </p>
        </section>
      </div>
    </>
  );
}
