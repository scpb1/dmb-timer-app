import './ScreenPageTabs.css';

export interface PageTab {
  id: string;
  label: string;
}

interface ScreenPageTabsProps {
  tabs: PageTab[];
  activeId: string;
  onChange: (id: string) => void;
}

export function ScreenPageTabs({ tabs, activeId, onChange }: ScreenPageTabsProps) {
  return (
    <nav className="screen-page-tabs" aria-label="Разделы">
      {tabs.map((tab) => {
        const active = tab.id === activeId;
        return (
          <button
            key={tab.id}
            type="button"
            className={`screen-page-tab${active ? ' screen-page-tab-active' : ''}`}
            aria-current={active ? 'page' : undefined}
            onClick={() => onChange(tab.id)}
          >
            {tab.label}
          </button>
        );
      })}
    </nav>
  );
}