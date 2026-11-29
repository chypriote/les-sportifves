export const formText = (form: FormData, name: string) => String(form.get(name) ?? "").trim();

export const orNull = (value: string) => value || null;
