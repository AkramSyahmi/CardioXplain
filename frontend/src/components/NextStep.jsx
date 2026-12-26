import { useId } from "react";
import { t } from "../i18n.jsx";
import "./NextStep.css";

/** The one thing to do after this page. children: its link or button. */
export default function NextStep({ title, about, children }) {
  const id = useId();
  return (
    <section className="card next-step" aria-labelledby={id}>
      <div>
        <p className="next-label">{t("Next step")}</p>
        <h2 id={id}>{title}</h2>
        <p>{about}</p>
      </div>
      {children}
    </section>
  );
}
