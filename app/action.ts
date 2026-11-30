// The action module: the plumbing that every route action and its page share.
import { formText } from "./form";
import { useT } from "./i18n";
import type { MessageKey } from "./i18n/fr";

// The answer of a handler that has nothing to say.
export type NoError = { error?: undefined };

type Handlers = Record<string, () => unknown>;

// Runs the handler of the form's "intent". The key "" is for a form that sends none.
// An unknown intent answers 400. The role check stays in the route, before this call.
export function dispatch<H extends Handlers>(form: FormData, handlers: H): ReturnType<H[keyof H]> {
  const intent = formText(form, "intent");
  if (!Object.hasOwn(handlers, intent)) throw new Response("Bad request", { status: 400 });
  return handlers[intent]() as ReturnType<H[keyof H]>;
}

export type ErrorCode = MessageKey extends infer K ? (K extends `error.${infer Code}` ? Code : never) : never;

// The text of an error code, in the language of the page.
export function useErrorText(): (code: ErrorCode) => string {
  const t = useT();
  return (code) => t(`error.${code}`);
}
