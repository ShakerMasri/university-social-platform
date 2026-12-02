"use client";
import { useState } from "react";
import { classNames } from "../class-names";
import styles from "./feedback.module.css";

export type FeedbackTone = "info" | "success" | "error";

/**
 * One feedback line per form, present from the first render so it is
 * announced. Focus moves to it after each result, so keyboard and screen
 * reader users land on the outcome. Each form on a page uses its own id.
 */
export function useFeedback(id = "identity-feedback") {
  const [state, setState] = useState<{ message: string; tone: FeedbackTone }>({ message: "", tone: "info" });
  const show = (message: string, tone: FeedbackTone) => {
    setState({ message, tone });
    requestAnimationFrame(() => document.getElementById(id)?.focus());
  };
  return { ...state, id, show, clear: () => setState({ message: "", tone: "info" }) };
}

/** The result line itself: a polite status that can take focus. */
export function Feedback({ id = "identity-feedback", message, tone }: { id?: string; message: string; tone: FeedbackTone }) {
  return <p id={id} role="status" tabIndex={-1} className={classNames(styles.feedback, message && styles[tone])}>{message}</p>;
}
