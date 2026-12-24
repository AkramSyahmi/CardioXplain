import { t } from "../i18n.jsx";

/** Shown while a saved AI text is translated, or when that did not work: then the original stays on the page. */
export default function TranslationNote({ state, retry }) {
  if (!state) return null;
  return (
    <p className="help translation-note" role="status">
      {state === "working" ? t("Translating to English...") : (
        <>
          {t("This text could not be translated now, so it is shown in the language it was written in.")}{" "}
          <button type="button" className="btn btn-light" onClick={retry}>{t("Try Again")}</button>
        </>
      )}
    </p>
  );
}
