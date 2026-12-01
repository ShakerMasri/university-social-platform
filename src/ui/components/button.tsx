import Link from "next/link";
import type { AnchorHTMLAttributes, ButtonHTMLAttributes, ReactNode } from "react";
import { classNames } from "../class-names";
import styles from "./button.module.css";

export type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";
export type ButtonSize = "default" | "compact";

type CommonProps = { variant?: ButtonVariant; size?: ButtonSize; icon?: ReactNode };

function buttonClass(variant: ButtonVariant, size: ButtonSize, extra?: string) {
  return classNames(styles.button, styles[variant], size === "compact" && styles.compact, extra);
}

/** The button look for a plain <button> that another component renders. */
export function buttonClassName(variant: ButtonVariant = "secondary", size: ButtonSize = "default") {
  return buttonClass(variant, size);
}

export type ButtonProps = CommonProps & ButtonHTMLAttributes<HTMLButtonElement> & {
  /**
   * Work in progress. The button stays focusable (aria-disabled, not disabled)
   * so keyboard and screen reader focus is not lost, and activation is ignored.
   * Only set from client state.
   */
  pending?: boolean;
};

export function Button({ variant = "primary", size = "default", icon, pending = false, className, children, type = "button", onClick, disabled, "aria-disabled": ariaDisabled, ...props }: ButtonProps) {
  // aria-disabled (unlike disabled) keeps the button focusable: used while
  // pending, and by callers that make a focused button unavailable.
  const inactive = pending || ariaDisabled === true || ariaDisabled === "true";
  return (
    <button
      {...props}
      type={type}
      disabled={disabled}
      aria-disabled={inactive || undefined}
      aria-busy={pending || undefined}
      onClick={inactive ? (event) => event.preventDefault() : onClick}
      className={buttonClass(variant, size, className)}
    >
      {pending ? <span className={styles.spinner} aria-hidden="true" /> : icon && <span className={styles.icon}>{icon}</span>}
      {children}
    </button>
  );
}

export type ButtonLinkProps = CommonProps & Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "href"> & {
  href: string;
  /** Pass false when the destination does costly or budgeted work (search). */
  prefetch?: boolean;
  /**
   * Render a plain <a> instead of the router link, for a jump within the
   * same page (`#id`): the browser then fires `hashchange`, which the
   * router's soft navigation does not.
   */
  plain?: boolean;
};

/** A link styled as a button, for navigation. Use Button for actions. */
export function ButtonLink({ variant = "secondary", size = "default", icon, className, children, href, prefetch, plain = false, ...props }: ButtonLinkProps) {
  const content = <>{icon && <span className={styles.icon}>{icon}</span>}{children}</>;
  if (plain) return <a {...props} href={href} className={buttonClass(variant, size, className)}>{content}</a>;
  return (
    <Link {...props} href={href} prefetch={prefetch} className={buttonClass(variant, size, className)}>
      {content}
    </Link>
  );
}

export type IconButtonProps = Omit<ButtonProps, "children" | "icon" | "aria-label"> & {
  /** Accessible name; required because the button shows only an icon. */
  label: string;
  icon: ReactNode;
  /** Toggle state for toggle buttons; omit for plain actions. */
  pressed?: boolean;
};

export function IconButton({ label, icon, pressed, variant = "ghost", className, ...props }: IconButtonProps) {
  return (
    <Button {...props} variant={variant} aria-label={label} aria-pressed={pressed} className={classNames(styles.iconOnly, className)}>
      <span className={styles.icon}>{icon}</span>
    </Button>
  );
}
