import Icon from "./Icon.jsx";
import { t } from "../i18n.jsx";

/** One field's error message from the API, e.g. fields.ap_hi. The field can point to it: aria-describedby="ap_hi-error". */
export default function FieldError({ fields, name }) {
  if (!fields?.[name]) return null;
  return <p id={`${name}-error`} role="alert" className="field-error"><Icon name="alert" size={16} />{t(fields[name])}</p>;
}
