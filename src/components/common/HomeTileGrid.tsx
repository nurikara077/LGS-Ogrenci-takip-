import React, { type ReactNode } from 'react';
import {ChevronRight, type LucideIcon} from 'lucide-react';

export type HomeTileTone = 'navy' | 'red' | 'green' | 'amber' | 'purple';

export interface HomeTileBadge {
  label: string;
  tone?: HomeTileTone;
}

export interface HomeTileItem {
  tab: string;
  title: string;
  detail?: string;
  description?: string;
  Icon: LucideIcon;
  /** Optional status pill shown next to the title. */
  badge?: HomeTileBadge;
  /** Icon/accent colour for the tile. */
  tone?: HomeTileTone;
  /** The featured tile spans two columns and uses the navy hero surface. */
  featured?: boolean;
  /** Optional 0-100 progress meter, only rendered for the featured tile. */
  progress?: number;
  /** Optional call-to-action hint, only rendered for the featured tile. */
  cta?: string;
}

interface HomeTileGridProps {
  subtitle: string;
  items: HomeTileItem[];
  onNavigate: (tab: string) => void;
  eyebrow?: string;
  title?: string;
  /** Status chips rendered on the right side of the greeting. */
  aside?: ReactNode;
}

export const HomeTileGrid: React.FC<HomeTileGridProps> = ({
  subtitle,
  items,
  onNavigate,
  eyebrow,
  title,
  aside,
}) => {
  const hasEnhancedPresentation = Boolean(
    eyebrow
    || title
    || aside
    || items.some((item) => item.badge || item.tone || item.featured || item.progress !== undefined || item.cta),
  );

  return (
    <section className="tarhan-home-hub" aria-label="Tarhan360 ana menüsü">
      {hasEnhancedPresentation ? (
        <header className="tarhan-home-hero">
          <div className="tarhan-home-hero-copy">
            {eyebrow && <p className="tarhan-home-eyebrow">{eyebrow}</p>}
            <h1>{title ?? 'Tarhan360'}</h1>
            <p className="tarhan-home-subtitle">{subtitle}</p>
          </div>
          {aside && <div className="tarhan-home-hero-aside">{aside}</div>}
        </header>
      ) : (
        <div className="tarhan-home-wordmark">
          <h1>Tarhan360</h1>
          <p>{subtitle}</p>
        </div>
      )}
      <div className={`tarhan-home-tiles${items.length === 4 ? ' tarhan-home-tiles--4' : ''}`}>
        {items.map(({tab, title: tileTitle, detail, description, Icon, badge, tone, featured, progress, cta}) => {
          const progressValue = typeof progress === 'number'
            ? Math.max(0, Math.min(100, Math.round(progress)))
            : undefined;

          if (!hasEnhancedPresentation) {
            return (
              <button key={tab} type="button" className="tarhan-home-tile" data-home-tab={tab} onClick={() => onNavigate(tab)}>
                <span className="tarhan-home-tile-top">
                  <span className="tarhan-home-tile-icon"><Icon aria-hidden="true" /></span>
                  <ChevronRight className="tarhan-home-tile-arrow" aria-hidden="true" />
                </span>
                <span className="tarhan-home-tile-copy">
                  <strong>{tileTitle}</strong>
                  {detail && <span className="tarhan-home-tile-detail">{detail}</span>}
                  {description && <small>{description}</small>}
                </span>
              </button>
            );
          }

          return (
            <button
              key={tab}
              type="button"
              className={`tarhan-home-tile${featured ? ' is-featured' : ''}${tone ? ` tone-${tone}` : ''}`}
              data-home-tab={tab} onClick={() => onNavigate(tab)}
            >
              <span className="tarhan-home-tile-top">
                <span className="tarhan-home-tile-icon"><Icon aria-hidden="true" /></span>
                <ChevronRight className="tarhan-home-tile-arrow" aria-hidden="true" />
              </span>
              <span className="tarhan-home-tile-copy">
                <span className="tarhan-home-tile-heading">
                  <strong>{tileTitle}</strong>
                  {badge && (
                    <span className={`tarhan-home-tile-badge tone-${badge.tone ?? 'navy'}`}>
                      {badge.label}
                    </span>
                  )}
                </span>
                {detail && <span className="tarhan-home-tile-detail">{detail}</span>}
                {description && <small>{description}</small>}
                {featured && progressValue !== undefined && (
                  <span className="tarhan-home-tile-progress" aria-hidden="true">
                    <span style={{width: `${progressValue}%`}} />
                  </span>
                )}
                {featured && cta && <span className="tarhan-home-tile-cta">{cta} →</span>}
              </span>
              {featured && progressValue !== undefined && (
                <span className="tarhan-home-tile-featured-aside" aria-hidden="true">
                  <span className="tarhan-home-tile-featured-value">%{progressValue}</span>
                  <span className="tarhan-home-tile-featured-label">tamamlandı</span>
                </span>
              )}
            </button>
          );
        })}
      </div>
    </section>
  );
};
