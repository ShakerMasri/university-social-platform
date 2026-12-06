"use client";
import { useId } from "react";
import { useHydrated } from "@/app/use-hydrated";
import { ArrowDownIcon, ArrowUpIcon } from "../icons";
import styles from "./vote-control.module.css";

export type VoteDirection = "up" | "down";

/**
 * Names from the votes dictionary (src/i18n/votes.ts). Button names stay the
 * same in both states ("Upvote"); aria-pressed tells whether it is applied.
 */
export type VoteControlLabels = { group: string; upvotes: string; add: string; down: string };

export type VoteControlProps = {
  upvotes: number;
  current: VoteDirection | null;
  locale: string;
  labels: VoteControlLabels;
  /** Called with the arrow pressed; pressing the current vote again removes it. Omit for a read-only display. */
  onVote?: (direction: VoteDirection) => void;
  disabled?: boolean;
  /** A vote is being saved: buttons stay focusable but ignore presses. */
  pending?: boolean;
  /**
   * Voting was refused (access changed): buttons stay in place and focusable
   * (aria-disabled, not disabled) but ignore presses, so keyboard focus on
   * them is not dropped to the page.
   */
  unavailable?: boolean;
  /** Shown as a tooltip on the group, such as why voting is unavailable. */
  hint?: string;
};

/**
 * Up and down vote pill (owner decision 2026-11-29, replacing the 2026-11-03
 * separate totals): only the upvote count is shown. The downvote arrow has no
 * count, only its pressed state, so nobody sees how many downvotes something
 * got. The current vote's arrow is filled and aria-pressed. Presentational:
 * the caller saves the vote and reports results.
 */
export function VoteControl({ upvotes, current, locale, labels, onVote, disabled = false, pending = false, unavailable = false, hint }: VoteControlProps) {
  const hydrated = useHydrated();
  const id = useId();
  const inactive = disabled || !onVote || !hydrated;

  function press(direction: VoteDirection) {
    if (!pending && !unavailable) onVote?.(direction);
  }

  return (
    <div role="group" aria-label={labels.group} className={styles.pill} aria-busy={pending || undefined} title={hint}>
      <button
        type="button" className={styles.vote} disabled={inactive} aria-disabled={unavailable || undefined}
        aria-pressed={current === "up"} aria-label={labels.add}
        aria-describedby={`${id}-up`} onClick={() => press("up")}
      >
        <ArrowUpIcon filled={current === "up"} size={18} />
        <span className={styles.count} id={`${id}-up`} data-vote-count="up">
          <span className="ui-visually-hidden">{labels.upvotes}: </span>
          <bdi>{new Intl.NumberFormat(locale).format(upvotes)}</bdi>
        </span>
      </button>
      <span className={styles.divider} aria-hidden="true" />
      <button
        type="button" className={styles.vote} disabled={inactive} aria-disabled={unavailable || undefined}
        aria-pressed={current === "down"} aria-label={labels.down}
        onClick={() => press("down")}
      >
        <ArrowDownIcon filled={current === "down"} size={18} />
      </button>
    </div>
  );
}
