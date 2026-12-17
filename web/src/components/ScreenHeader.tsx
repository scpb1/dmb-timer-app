import type { ReactNode } from 'react';

import './ScreenHeader.css';

interface ScreenHeaderProps {
  title: string;
  onBack?: () => void;
  right?: ReactNode;
}

export function ScreenHeader({ title, onBack, right }: ScreenHeaderProps) {
  return (
    <header className="screen-header">
      {onBack ? (
        <button type="button" className="screen-header-back" onClick={onBack} aria-label="Назад">
          ‹
        </button>
      ) : null}
      <h1 className="screen-header-title">{title}</h1>
      {right ? <div className="screen-header-right">{right}</div> : null}
    </header>
  );
}