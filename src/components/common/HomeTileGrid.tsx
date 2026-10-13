import React from 'react';
import {ChevronRight, type LucideIcon} from 'lucide-react';

export interface HomeTileItem {
  tab: string;
  title: string;
  detail?: string;
  description?: string;
  Icon: LucideIcon;
}

interface HomeTileGridProps {
  subtitle: string;
  items: HomeTileItem[];
  onNavigate: (tab: string) => void;
}

export const HomeTileGrid: React.FC<HomeTileGridProps> = ({subtitle, items, onNavigate}) => (
  <section className="tarhan-home-hub" aria-label="Tarhan360 ana menüsü">
    <div className="tarhan-home-wordmark">
      <span className="tarhan-eyebrow">BAŞAKŞEHİR TARHAN KOLEJİ</span>
      <h1>Tarhan360</h1>
      <p>{subtitle}</p>
    </div>
    <div className="tarhan-home-tiles">
      {items.map(({tab, title, detail, description, Icon}) => (
        <button key={tab} type="button" className="tarhan-home-tile" onClick={() => onNavigate(tab)}>
          <span className="tarhan-home-tile-top">
            <span className="tarhan-home-tile-icon"><Icon aria-hidden="true" /></span>
            <ChevronRight className="tarhan-home-tile-arrow" aria-hidden="true" />
          </span>
          <span className="tarhan-home-tile-copy">
            <strong>{title}</strong>
            {detail && <span className="tarhan-home-tile-detail">{detail}</span>}
            {description && <small>{description}</small>}
          </span>
        </button>
      ))}
    </div>
  </section>
);
