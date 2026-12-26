// UC-700 Use Care Navigator (Figure 3.33). The chat lives only in this page; nothing is stored.
import { memo, useEffect, useLayoutEffect, useRef, useState } from "react";
import { rich, t } from "../i18n.jsx";
import Markdown from "react-markdown";
import { Link } from "react-router";
import { apiRequest } from "../api.js";
import Icon from "../components/Icon.jsx";
import PageHeader from "../components/PageHeader.jsx";
import { formatDate } from "../format.js";
import useMedia from "../useMedia.js";
import usePageTitle from "../usePageTitle.js";
import { scrollBehavior } from "../motion.js";
import "./NavigatorPage.css";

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
const BoldLine = ({ children }) => <p className="reply-heading"><strong>{children}</strong></p>;
const REPLY_COMPONENTS = { h1: BoldLine, h2: BoldLine, h3: BoldLine, h4: BoldLine };

/** memo: an answer never changes, so typing the next question does not draw every earlier one again. */
const Answer = memo(function Answer({ text }) {
  return <Markdown allowedElements={REPLY_ELEMENTS} components={REPLY_COMPONENTS} unwrapDisallowed>{text}</Markdown>;
});

export default function NavigatorPage() {
  // role: "user" | "assistant" | "error" (error lines are shown but never sent back to the LLM)
  const [messages, setMessages] = useState([]);
  const [question, setQuestion] = useState("");
  const [busy, setBusy] = useState(false);
  const [latest, setLatest] = useState(); // undefined: not known, null: no assessment yet
  const desktop = useMedia("(min-width: 1101px)");
  usePageTitle(t("Care Navigator")); // the desktop page has no PageHeader
  const chat = useRef(0); // goes up with every new conversation, so a late answer to the old one is dropped
  const head = useRef(null);
  const log = useRef(null);
  const dock = useRef(null);
  const input = useRef(null);
  const scrolledTo = useRef(0);
  const path = useRef(null); // desktop: where the last automatic scroll started and ended

  useEffect(() => {
    apiRequest("/history").then(({ predictions }) => setLatest(predictions[0] ?? null)).catch(() => {});
  }, []);

  // Bring the newest question to the top of the chat, so its answer is read from the first line.
  // If the user scrolled away while waiting for the answer, leave them there.
  useEffect(() => {
    if (desktop) return;
    const box = log.current;
    const question = [...box.querySelectorAll(".msg-user")].at(-1);
    if (!question || (!busy && Math.abs(box.scrollTop - scrolledTo.current) > 40)) return;
    box.scrollTop += question.getBoundingClientRect().top - box.getBoundingClientRect().top;
    scrolledTo.current = box.scrollTop;
  }, [messages, busy, desktop]);

  // Desktop: the question box grows with the text, and the page moves with it, so the last answer is not covered.
  const dockHeight = useRef(0);
  // The position before the text changed. Reading it later is too late: a page that got shorter has already been moved.
  const scrollBefore = useRef(0);
  useEffect(() => {
    const remember = () => { scrollBefore.current = window.scrollY; };
    window.addEventListener("scroll", remember, { passive: true });
    return () => window.removeEventListener("scroll", remember);
  }, []);
  useLayoutEffect(() => {
    if (!desktop) return;
    if (!CSS.supports?.("field-sizing", "content")) { // e.g. older Firefox: the CSS cannot do it there
      input.current.style.height = "auto";
      input.current.style.height = `${input.current.scrollHeight}px`;
    }
    const height = dock.current.offsetHeight;
    const grown = height - dockHeight.current;
    dockHeight.current = height;
    if (busy || !path.current || !grown) return;
    path.current = { from: path.current.from + grown, to: path.current.to + grown };
    window.scrollTo({ top: scrollBefore.current + grown, behavior: "instant" });
  }, [question, busy, desktop]);

  // Desktop: the page scrolls, not a box. Show the newest question and its answer between the title and the question box;
  // a long answer stops with its question at the top, so it is read from the first line.
  useEffect(() => {
    const question = desktop && [...log.current.querySelectorAll(".msg-user")].at(-1);
    if (!question) return;
    const from = window.scrollY;
    const left = path.current && (from < path.current.from - 40 || from > path.current.to + 40);
    if (!busy && left) return; // the user scrolled away while waiting
    const room = window.innerHeight - dock.current.offsetHeight;
    const by = Math.min(question.getBoundingClientRect().top - head.current.offsetHeight - 8, log.current.getBoundingClientRect().bottom + 24 - room);
    path.current = { from, to: from + Math.max(by, 0) };
    if (by <= 0) return;
    window.scrollBy({ top: by, behavior: scrollBehavior() });
  }, [messages, busy, desktop]);

  async function send(text) {
    const message = text.trim();
    if (!message || busy) return;
    // Leave out errors and the questions they belong to: those go back into the box to be sent again.
    const history = messages.filter((m, i) => m.role !== "error" && messages[i + 1]?.role !== "error").map(({ role, content }) => ({ role, content }));
    const mine = chat.current;
    setMessages((current) => [...current, { role: "user", content: message }]);
    setQuestion("");
    setBusy(true);
    try {
      const data = await apiRequest("/navigator", { method: "POST", body: { message, history } });
      if (chat.current !== mine) return;
      setMessages((current) => [...current, { role: "assistant", content: data.reply }]);
    } catch (err) {
      if (chat.current !== mine) return;
      setMessages((current) => [...current, { role: "error", content: err.message }]);
      setQuestion((typed) => typed || message);
    } finally {
      if (chat.current === mine) setBusy(false);
    }
  }

  function startAgain() {
    chat.current += 1;
    path.current = null;
    setMessages([]);
    setQuestion("");
    setBusy(false);
    window.scrollTo({ top: 0, behavior: "instant" });
    input.current.focus({ preventScroll: true });
  }

  function submit(event) {
    event.preventDefault();
    send(question);
  }

  // Enter sends, Shift+Enter starts a new line. isComposing: Enter is still picking a word (e.g. Chinese input).
  function onKeyDown(event) {
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) submit(event);
  }

  const suggested = (latest === null ? GENERAL : [...ABOUT_RESULT, ...GENERAL]).map((text) => t(text));

  // The parts below are the same on every screen; only their arrangement differs.
  const facts = (
    <>
      {latest === null ? (
        <p>{t("You have no result yet, so I can only answer general questions.")}{" "}
          <Link to="/assessment">{t("Start an assessment")}</Link></p>
      ) : (
        <>
          <p>{rich("<b>I can see:</b> the risk category of your latest result and the three factors that affected it most.")}</p>
          <p>{rich("<b>I cannot see:</b> your exact score, older results, What-If results or Health Action Plan.")}</p>
        </>
      )}
      <p>{rich("<b>Not saved:</b> this chat clears when you leave or refresh the page.")}</p>
    </>
  );
  const conversation = messages.map((m, i) => (
    <li key={i} className={`msg msg-${m.role}`}>
      <strong className={desktop ? "visually-hidden" : undefined}>{t(SPEAKER[m.role])}:</strong>{" "}
      {m.role === "error" ? <span role="alert">{t(m.content)}</span>
        : m.role === "assistant" ? <Answer text={m.content} />
        : m.content}
    </li>
  ));
  const note = (
    <>
      {question.length >= MAX_QUESTION - 100 && <b>{t("{n} of {max} characters used.", { n: question.length, max: MAX_QUESTION })} </b>}
      {t("AI answers can be wrong. Your result is an estimate, not a diagnosis or a forecast for future years.")}
    </>
  );
  const emergency = (
    <>
      <Icon name="alert" size={20} />
      <span>{rich("<b>Chest pain or trouble breathing?</b> Do not wait for an answer here. Call <b>999</b> in Malaysia, or your local emergency number.")}</span>
    </>
  );
  const form = (
    <form className="ask" onSubmit={submit} data-unsaved={Boolean(messages.length || question.trim()) || undefined}>
      <label htmlFor="question" className="visually-hidden">{t("Your question")}</label>
      <textarea id="question" ref={input} rows={1} value={question} onChange={(e) => setQuestion(e.target.value)}
        onKeyDown={onKeyDown} maxLength={MAX_QUESTION} aria-describedby="chat-note"
        placeholder={t("Ask about heart health or your result...")} />
      {desktop ? (
        <button type="submit" className={busy ? "send is-busy" : question.trim() ? "send" : "send is-empty"} disabled={busy}>
          {!busy && <Icon name="up" size={22} />}<span className="visually-hidden">{t("Send")}</span>
        </button>
      ) : <button type="submit" disabled={busy}>{t("Send")}</button>}
    </form>
  );

  if (desktop) {
    const started = messages.length > 0;
    const asked = messages.map((m) => m.content);
    // At the start, and after that only under an answer: not while waiting and not under an error.
    const ideas = started && messages.at(-1).role !== "assistant" ? [] : suggested.filter((text) => !asked.includes(text));
    // The clicked question leaves the page, so the focus moves to the question box.
    const ask = (text) => { send(text); input.current.focus({ preventScroll: true }); };
    return (
      <div className={started ? "navigator is-started" : "navigator"}>
        <header className="nav-welcome" ref={head}>
          {!started && <span className="nav-icon" aria-hidden="true"><Icon name="pulse" size={32} /></span>}
          <h1>{t("Care Navigator")}</h1>
          {started && <button type="button" className="new-chat" onClick={startAgain}><Icon name="plus" size={18} />{t("New Conversation")}</button>}
          {!started && (
            <>
              <h2>{t("How can I help you today?")}</h2>
              <p>
                {latest === null ? <>{t("I'm an AI assistant. I can explain heart health and risk factors. You have no result yet, so I can only answer general questions.")} <Link to="/assessment">{t("Start an assessment")}</Link></>
                  : t("I'm an AI assistant. I can explain heart health, risk factors and the main factors in your latest result.")}
              </p>
            </>
          )}
        </header>

        <div className="nav-talk" ref={log}>
          <ol className="messages" role="log" aria-label={t("Conversation")}>
            {conversation}
            {busy && (
              <li className="msg msg-assistant msg-busy">
                <span className="typing" aria-hidden="true"><i /><i /><i /></span>{t("Preparing an answer...")}
              </li>
            )}
          </ol>
          {ideas.length > 0 && (
            <ul className={ideas.length === 4 ? "ideas ideas-even" : "ideas"} aria-label={t("Suggested questions")}>
              {ideas.map((text) => <li key={text}><button type="button" onClick={() => ask(text)}>{text}</button></li>)}
            </ul>
          )}
        </div>

        <div className="nav-dock" ref={dock}>
          <p className="emergency">{emergency}</p>
          {form}
          <div className="nav-foot">
            <p id="chat-note" className="help chat-note"><b>{t("Educational only, not medical advice.")}</b> {note}</p>
            <button type="button" className="facts-button" popoverTarget="nav-facts">{t("Privacy and limits")}</button>
            <div id="nav-facts" className="chat-facts" popover="auto" role="group" aria-label={t("Privacy and limits")}>
              {latest && <p>{rich("<b>Using your latest result,</b> {date}", { date: formatDate(latest.prediction_date) })}</p>}
              {facts}
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <>
      <PageHeader icon="chat" title={t("Care Navigator")} lead={t("Ask questions about your heart health and your results.")}>
        <span className="chip"><strong>{t("Educational only, not medical advice.")}</strong></span>
      </PageHeader>

      <div className="chat-layout">
        <section className="card chat" aria-labelledby="chat-heading">
          <div className="chat-head">
            <h2 id="chat-heading">{t("Health chat")}</h2>
            {latest && <span className="chip">{t("Using your latest result, {date}", { date: formatDate(latest.prediction_date) })}</span>}
          </div>
          <div className="chat-log" ref={log} role="log" aria-label={t("Conversation")} tabIndex={0}>
            <ol className="messages">
              <li className="msg msg-assistant">
                <strong>{t("Navigator")}:</strong> {t("Hello! I'm your CardioXplain Care Navigator, an AI assistant. I can explain heart health, risk factors and the main factors in your latest result. How can I help you today?")}
              </li>
              <li className="chat-facts">
                {facts}
              </li>
              {conversation}
              {busy && <li className="msg msg-assistant msg-busy">{t("Preparing an answer...")}</li>}
            </ol>
          </div>

          {form}
          <p id="chat-note" className="help chat-note">
            {note}
          </p>
        </section>

        <section className="chat-side" aria-labelledby="suggest-heading">
          <h2 id="suggest-heading">{t("Suggested questions")}</h2>
          <ul className="suggestions" aria-label={t("Suggested questions")}>
            {suggested.map((text) => (
              <li key={text}>
                <button type="button" onClick={() => send(text)} disabled={busy}>{text}</button>
              </li>
            ))}
          </ul>
          <p className="emergency">
            {emergency}
          </p>
        </section>
      </div>
    </>
  );
}
