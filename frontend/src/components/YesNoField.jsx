import FieldError from "./FieldError.jsx";
import { t } from "../i18n.jsx";

/** Yes / No radio buttons for smoke, alco and active (values "1" / "0"), shown as two pills. */
export default function YesNoField({ name, label, form, fields, onChange }) {
  return (
    <fieldset className="segmented">
      <legend>{t(label)}</legend>
      {[["1", "Yes"], ["0", "No"]].map(([value, text]) => (
        <label key={value}>
          <input type="radio" name={name} value={value} checked={form[name] === value} onChange={onChange}
            aria-label={`${t(label)}: ${t(text)}`} />
          {t(text)}
        </label>
      ))}
      <FieldError fields={fields} name={name} />
    </fieldset>
  );
}
