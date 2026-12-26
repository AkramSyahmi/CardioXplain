// UC-200 result page. Uses the result passed from the form, or loads it again after a refresh.
import { useEffect, useState } from "react";
import { t, useLanguage } from "../i18n.jsx";
import { Link, useLocation, useNavigationType, useParams } from "react-router";
import { apiRequest } from "../api.js";
import { useAuth } from "../auth.jsx";
import Icon from "../components/Icon.jsx";
import PageHeader from "../components/PageHeader.jsx";
import ResultView from "../components/ResultView.jsx";
import { formatDateTime } from "../format.js";
import Skeleton from "../components/Skeleton.jsx";
import { translateSaved } from "../usePlanTranslation.js";

export default function ResultPage() {
  const { id } = useParams();
  const { user } = useAuth();
  const { result: passed, user_id: owner } = useLocation().state ?? {};
  // The browser keeps this for the Back button, also after someone else signed in, so check whose result it is.
  const fromForm = passed?.prediction_id === Number(id) && owner === user.user_id;
  const returned = useNavigationType() === "POP";
  const [result, setResult] = useState(fromForm ? passed : null);
  const [error, setError] = useState("");
  const lang = useLanguage();
  const [failed, setFailed] = useState(""); // the language the explanation could not be translated to

  useEffect(() => {
    // The form's result is complete, so it is not loaded again. The browser keeps it for Back and refresh (POP): then
    // there can be a newer result or a plan, so those facts are asked again.
    if (fromForm && passed.prediction_date && !returned) return undefined;
    let current = true;
    apiRequest(`/history/${id}`)
      .then((saved) => current && setResult(fromForm ? { ...passed, prediction_date: saved.prediction_date, is_latest: saved.is_latest, plan_generated_at: saved.plan_generated_at } : saved))
      .catch((err) => current && !fromForm && setError(err.message));
    return () => { current = false; };
  }, [id, fromForm, passed, returned]);

  // A saved explanation in the other language is translated once; the server keeps it for next time.
  const written = result?.narrative?.language;
  const waiting = Boolean(written) && written !== lang;
  useEffect(() => {
    if (!waiting || failed === lang) return undefined;
    let current = true;
    translateSaved(`/history/${id}/translate`)
      .then(({ narrative }) => current && setResult((now) => ({ ...now, narrative })))
      .catch(() => current && setFailed(lang));
    return () => { current = false; };
  }, [id, lang, waiting, failed]);
  const translation = { state: !waiting ? "" : failed === lang ? "failed" : "working", retry: () => setFailed("") };

  return (
    <>
      <PageHeader icon="heart" title={t("Assessment Result")}
        lead={<><Link to="/history">{t("My History")}</Link> › {t("Assessment #{id}", { id })}
          {result?.prediction_date && <> · {formatDateTime(result.prediction_date)}</>}</>} />
      {error && <p role="alert" className="form-error"><Icon name="alert" size={18} />{t(error)}</p>}
      {!result && !error && <Skeleton cards={2} lines={5} />}
      {result && <ResultView result={result} translation={translation} />}
    </>
  );
}
