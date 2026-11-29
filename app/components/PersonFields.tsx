import { GENDERS } from "../people";
import { useT } from "../i18n";

type Values = {
  firstName?: string;
  surname?: string;
  email?: string | null;
  phone?: string | null;
  gender?: string | null;
  birthDate?: string | null;
  payerEmails?: string[];
};

export function PersonFields({ values = {} }: { values?: Values }) {
  const t = useT();
  return (
    <>
      <p>
        <label>
          {t("person.firstName")} <input name="firstName" defaultValue={values.firstName ?? ""} required />
        </label>
      </p>
      <p>
        <label>
          {t("person.surname")} <input name="surname" defaultValue={values.surname ?? ""} required />
        </label>
      </p>
      <p>
        <label>
          {t("person.email")} <input type="email" name="email" defaultValue={values.email ?? ""} />
        </label>
      </p>
      <p>
        <label>
          {t("person.phone")} <input name="phone" defaultValue={values.phone ?? ""} />
        </label>
      </p>
      <p>
        <label>
          {t("person.gender")}{" "}
          <select name="gender" defaultValue={values.gender ?? ""}>
            <option value=""></option>
            {GENDERS.map((g) => (
              <option key={g} value={g}>
                {t(`gender.${g}`)}
              </option>
            ))}
          </select>
        </label>
      </p>
      <p>
        <label>
          {t("person.birthDate")} <input type="date" name="birthDate" defaultValue={values.birthDate ?? ""} />
        </label>
      </p>
      <p>
        <label>
          {t("person.payerEmails")} <textarea name="payerEmails" defaultValue={(values.payerEmails ?? []).join("\n")} />
        </label>
      </p>
    </>
  );
}
