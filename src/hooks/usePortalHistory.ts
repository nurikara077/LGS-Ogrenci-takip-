import {useEffect, useRef} from 'react';

// Keep route details in this mounted portal only, never in a URL or persisted history.
export function usePortalHistory<T extends {view: string; nested?: boolean}>(
  scope: string | null, home: string, route: T, busy: boolean, restore: (entry: T) => void,
  canLeave: () => boolean = () => true,
) {
  const stack = useRef<{scope: string; token: string; entries: T[]; index: number} | null>(null);

  useEffect(() => {
    scope ??= stack.current?.scope ?? null;
    if (!scope) return;
    if (stack.current?.scope !== scope) {
      const token = crypto.randomUUID();
      stack.current = {scope, token, entries: [route], index: 0};
      history.replaceState({portal: token, index: 0}, '');
    }
    const current = stack.current;
    const {entries, index, token} = current;
    const sameView = entries[index].view === route.view;
    if (sameView && entries[index].nested && !route.nested && entries[index-1]?.view === route.view) {
      // Closing the detail in the UI consumes its history entry too.
      entries[--current.index] = route;
      history.back();
    } else if (sameView && entries[index].nested === route.nested) {
      entries[index] = route;
    } else if (route.view === home && index > 0) {
      entries[0] = route;
      current.index = 0;
      history.go(-index);
    } else {
      entries.splice(index + 1, entries.length, route);
      // The nested panel scrolls on mount. The list restores its own row on return.
      const previousScroll = history.scrollRestoration;
      if (route.nested) history.scrollRestoration = 'manual';
      history.pushState({portal: token, index: ++current.index}, '');
      if (route.nested) history.scrollRestoration = previousScroll;
    }

    function pop(event: PopStateEvent) {
      const target = event.state?.index;
      if (event.state?.portal !== token || !Number.isInteger(target) || !entries[target]) {
        // A previous sign-in or school cannot supply a route for this portal.
        if (!canLeave()) {
          history.pushState({portal: token, index: current.index}, '');
          return;
        }
        stack.current = null;
        restore(entries[0]);
        return;
      }
      if (target === current.index) return;
      if (busy || !canLeave()) {
        history.go(current.index - target);
        return;
      }
      current.index = target;
      restore(entries[target]);
    }
    window.addEventListener('popstate', pop);
    return () => window.removeEventListener('popstate', pop);
  });
}
