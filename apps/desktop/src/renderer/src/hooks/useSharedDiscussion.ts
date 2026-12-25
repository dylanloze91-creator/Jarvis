import { useCallback, useEffect, useMemo, useRef } from 'react';
import { DiscussionFollower, type ShownChat } from '@/lib/discussionFollower';

/** La fenêtre suit la discussion commune au PC, au téléphone et aux enceintes (voir `DiscussionFollower`). */
export function useSharedDiscussion(chat: ShownChat, enabled = true): { startNew: () => void } {
  const live = useRef(chat);
  live.current = chat;
  const follower = useMemo(
    () =>
      new DiscussionFollower(() => live.current, {
        state: () => window.jarvis.discussion.state(),
        startNew: () => window.jarvis.discussion.startNew(),
        get: (id) => window.jarvis.history.get(id),
      }),
    [],
  );

  useEffect(() => {
    if (!enabled) return;
    void follower.open().catch(() => undefined);
    return window.jarvis.discussion.onChange((change) => void follower.change(change));
  }, [enabled, follower]);

  useEffect(() => {
    if (!chat.busy) void follower.turnEnded();
  }, [chat.busy, follower]);

  return { startNew: useCallback(() => follower.startNew(), [follower]) };
}
