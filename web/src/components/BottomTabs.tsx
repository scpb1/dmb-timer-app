import './BottomTabs.css';

export interface BottomTab {
  id: string;
  label: string;
}

interface BottomTabsProps {
  tabs: BottomTab[];
  activeId: string;
  onChange: (id: string) => void;
}

export function BottomTabs({ tabs, activeId, onChange }: BottomTabsProps) {
  return (
    <nav className="bottom-tabs" aria-label="Навигация">
      {tabs.map((tab) => {
        const active = tab.id === activeId;
        return (
          <button
            key={tab.id}
            type="button"
            className={`bottom-tab${active ? ' bottom-tab-active' : ''}`}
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