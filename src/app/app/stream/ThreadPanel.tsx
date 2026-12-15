import type { ReactNode } from "react";
import Link from "next/link";
import { ThreadClose } from "./ThreadClose";
import { faceStyle } from "@/lib/avatars";

// quote: the earlier message this one answers, shown on its own line above the reply with a curved line down to the replier.
export type PanelMessage = { id: string; who: string; initial: string; email?: string; time: string; lines: string[]; quote?: { who: string; initial: string; text: string }; cards?: ReactNode };
type Props = {
  title: string;
  participants: string;
  createdBy: string;
  day: string;
  root: PanelMessage;
  replies: PanelMessage[];
  closeHref: string;
  // Header controls beside the close button, such as Mark as done.
  actions?: ReactNode;
  done?: boolean;
  doneLabel?: string;
  // Opens the same thread in the big chat column.
  open?: { href: string; label: string };
  labels: { panel: string; close: string; createdBy: string };
  // The reply box.
  children?: ReactNode;
};

const Message = ({ m }: { m: PanelMessage }) => (
  <li className={m.quote ? "tp-msg tp-answer" : "tp-msg"}>
    {m.quote && (
      <p className="tp-replyto">
        <span className="tp-mini" aria-hidden="true">{m.quote.initial}</span>
        <b>{m.quote.who}</b> <span className="tp-excerpt">{m.quote.text}</span>
      </p>
    )}
    <span className="tp-av" aria-hidden="true" style={faceStyle(m.email)}>{m.initial}</span>
    <div>
      <p className="tp-who"><b>{m.who}</b><time>{m.time}</time></p>
      {m.lines.map((l, i) => <p key={i} className="tp-line">{l}</p>)}
      {m.cards}
    </div>
  </li>
);

// The thread on the right: its title and people, then the first message and the replies as one chat, in time order.
export function ThreadPanel({ title, participants, createdBy, day, root, replies, closeHref, actions, done, doneLabel, open, labels, children }: Props) {
  const [by1, by2] = labels.createdBy.split("{who}");
  return (
    <aside className="thread-panel" aria-label={labels.panel}>
      <header className="tp-head">
        <div>
          <p className="tp-label">{title}{done && <span className="tp-done-badge">{doneLabel}</span>}</p>
          <p className="tp-sub">{participants}</p>
        </div>
        {actions}
        {open && (
          <Link className="tp-open" href={open.href} scroll={false} aria-label={open.label} title={open.label}>
            <svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true"><path d="M9.5 2.5h4v4M13.5 2.5 8.5 7.5M6.5 13.5h-4v-4M2.5 13.5l5-5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
          </Link>
        )}
        <ThreadClose href={closeHref} label={labels.close} />
      </header>
      <div className="tp-intro">
        <span className="tp-art" aria-hidden="true">#</span>
        <h2>{title}</h2>
        <p>{by1}<b>{createdBy}</b>{by2}</p>
      </div>
      <p className="tp-day"><span>{day}</span></p>
      <ol className="tp-list">{[root, ...replies].map((m) => <Message key={m.id} m={m} />)}</ol>
      {children}
    </aside>
  );
}
