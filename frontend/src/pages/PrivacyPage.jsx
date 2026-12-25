// Privacy Notice (CHANGES.md #105). Anyone can read it, also before making an account. What it says must match the code:
// llm_service.py decides what goes to the AI company and models.py what is stored.
import { Link } from "react-router";
import { useAuth } from "../auth.jsx";
import LanguageMenu from "../components/LanguageMenu.jsx";
import Layout from "../components/Layout.jsx";
import PageHeader from "../components/PageHeader.jsx";
import { rich, t } from "../i18n.jsx";
import "./PrivacyPage.css";

function Notice() {
  return (
    <>
      <PageHeader icon="eye" title={t("Privacy Notice")} lead={t("What CardioXplain does with your information. Last changed on 25 December 2026.")} />
      <div className="privacy">
        <section className="card">
          <h2>{t("In short")}</h2>
          <ul>
            <li>{t("CardioXplain is a student project for education. It is not a medical service.")}</li>
            <li>{rich("Some of your health answers are sent to <b>DeepSeek, an AI company in China</b>, which writes the explanations, plans and chat replies.")}</li>
            <li>{t("Your name, email address and password are never sent to DeepSeek.")}</li>
          </ul>
        </section>

        <section className="card">
          <h2>{t("What is sent to DeepSeek")}</h2>
          <ul>
            <li>{rich("<b>Your result:</b> the estimate, the risk category, the three main factors with their values, and your smoking, alcohol and exercise answers.")}</li>
            <li>{rich("<b>What-If Simulator:</b> both estimates and the values you changed.")}</li>
            <li>{rich("<b>Health Action Plan:</b> your result, habits, weight and BMI, and your blood pressure when it is very high.")}</li>
            <li>{rich("<b>Care Navigator:</b> your question, the last messages of the chat, your risk category and three main factors.")}</li>
            <li>{rich("<b>Changing the language:</b> the saved explanation or plan that needs a translation.")}</li>
          </ul>
          <p>{t("Your age is sent only when it is one of the main factors or outside the ages the model learned from.")}</p>
          <p>{t("Email addresses, MyKad numbers and mobile numbers are removed from your chat questions before sending. Names and addresses cannot be recognised, so please do not type them.")}</p>
          <p>{t("DeepSeek handles this information under its own terms. This project cannot see or control how long DeepSeek keeps it.")}</p>
        </section>

        <section className="card">
          <h2>{t("What is stored")}</h2>
          <ul>
            <li>{rich("<b>In the project's database:</b> your name, email address, a protected form of your password, your assessments, results, explanations and health plans.")}</li>
            <li>{rich("<b>In the activity log:</b> your account number, what was done and when. It has no health values, chat messages or passwords.")}</li>
            <li>{rich("<b>In this browser:</b> your sign-in, language, menu choice and ticked plan tasks.")}</li>
            <li>{rich("<b>Not stored by CardioXplain:</b> Care Navigator chats and What-If results.")}</li>
          </ul>
          <p>{t("Administrators see your name, email address and number of assessments, not your health answers or results. The person who runs the server can open the database.")}</p>
          <p>{t("Stored information is not deleted automatically, and there is no delete button yet. To correct or delete it, ask the student who runs this project.")}</p>
        </section>

        <section className="card">
          <h2>{t("Limits of the system")}</h2>
          <ul>
            <li>{t("The estimate is not a diagnosis and does not predict your future. The model can be wrong.")}</li>
            <li>{t("It is less reliable for people younger or older than those the model learned from.")}</li>
            <li>{t("AI texts are checked automatically, but mistakes can remain. Ask a doctor before you act on them.")}</li>
            <li>{rich("<b>Chest pain or trouble breathing?</b> Call <b>999</b>. Do not use this website for emergencies.")}</li>
          </ul>
          <p>{t("If you do not agree, please do not create an account or enter health information.")}</p>
        </section>
      </div>
    </>
  );
}

export default function PrivacyPage() {
  const { user, loading } = useAuth();
  if (loading) return <p>{t("Loading...")}</p>;
  if (user) return <Layout key={user.user_id}><Notice /></Layout>;
  return (
    <div className="page privacy-public">
      <main id="main">
        <nav className="privacy-bar"><Link className="btn btn-light" to="/login">{t("Back to sign in")}</Link><LanguageMenu /></nav>
        <Notice />
      </main>
    </div>
  );
}
