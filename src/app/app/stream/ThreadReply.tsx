import { postMessage } from "./actions";
import { SendButton } from "./SendButton";
import { Composer, type ComposerLabels } from "./Composer";
import type { MentionItem } from "@/domain/mentions";

// The reply box under a thread: the same message box as the chat, "@" list included, sent into that thread.
export function ThreadReply({ projectId, threadId, labels, composer, mentions }: { projectId: string; threadId: string; labels: { send: string }; composer: ComposerLabels; mentions?: MentionItem[] }) {
  return (
    <form className="tp-reply comp" action={postMessage}>
      <input type="hidden" name="projectId" value={projectId} />
      <input type="hidden" name="thread" value={threadId} />
      <div className="comp-row">
        <Composer disabled={false} mentions={mentions} labels={composer} />
        <SendButton label={labels.send}>
          <svg viewBox="1343 1109 22 22" width="22" height="22" aria-hidden="true"><path d="M1354 1125.5V1114.5M1358.58 1119.08L1354 1114.5L1349.42 1119.08" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </SendButton>
      </div>
    </form>
  );
}
