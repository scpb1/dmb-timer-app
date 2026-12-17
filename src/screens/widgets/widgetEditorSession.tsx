import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';

import type { WidgetDraft } from '@/types/widgets';

interface WidgetEditSession {
  key: string;
  draft: WidgetDraft;
  savedId: string | null;
}

interface WidgetEditorSessionValue {
  session: WidgetEditSession | null;
  ensure: (key: string, draft: WidgetDraft, savedId: string | null) => void;
  patch: (partial: Partial<WidgetDraft>) => void;
  bindSaved: (savedId: string) => void;
}

const WidgetEditorSessionContext = createContext<WidgetEditorSessionValue | null>(null);

export function WidgetEditorSessionProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<WidgetEditSession | null>(null);

  const ensure = useCallback((key: string, draft: WidgetDraft, savedId: string | null) => {
    setSession((current) => (current?.key === key ? current : { key, draft, savedId }));
  }, []);

  const patch = useCallback((partial: Partial<WidgetDraft>) => {
    setSession((current) =>
      current ? { ...current, draft: { ...current.draft, ...partial } } : current,
    );
  }, []);

  const bindSaved = useCallback((savedId: string) => {
    setSession((current) => (current ? { ...current, savedId } : current));
  }, []);

  const value = useMemo(
    () => ({ session, ensure, patch, bindSaved }),
    [session, ensure, patch, bindSaved],
  );

  return (
    <WidgetEditorSessionContext.Provider value={value}>
      {children}
    </WidgetEditorSessionContext.Provider>
  );
}

export function useWidgetEditorSession(): WidgetEditorSessionValue {
  const value = useContext(WidgetEditorSessionContext);
  if (!value) {
    throw new Error('Настройка виджета открыта вне своего стека');
  }
  return value;
}
