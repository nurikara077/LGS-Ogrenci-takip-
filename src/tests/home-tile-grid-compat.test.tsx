import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {describe, expect, it} from 'vitest';
import {BookOpen} from 'lucide-react';
import {HomeTileGrid} from '../components/common/HomeTileGrid';

describe('HomeTileGrid presentation compatibility', () => {
  it('keeps the legacy presentation for callers without enhanced props', () => {
    const html = renderToStaticMarkup(
      <HomeTileGrid
        subtitle="Kurum yöneticisi"
        items={[{tab: 'admin', title: 'Yönetim', Icon: BookOpen}]}
        onNavigate={() => undefined}
      />,
    );

    expect(html).toContain('class="tarhan-home-wordmark"');
    expect(html).not.toContain('tarhan-home-hero');
    expect(html).toContain('>Tarhan360</h1>');
  });

  it('renders enhanced greetings and status cards when requested', () => {
    const html = renderToStaticMarkup(
      <HomeTileGrid
        eyebrow="Öğretmen Portalı"
        title="Merhaba, Test"
        subtitle="Tarih"
        aside={<span className="tarhan-home-chip">Özet</span>}
        items={[{
          tab: 'planner',
          title: 'Ödev Planla',
          Icon: BookOpen,
          featured: true,
          tone: 'navy',
          badge: {label: 'Hızlı işlem', tone: 'navy'},
          cta: 'Plan oluştur',
        }]}
        onNavigate={() => undefined}
      />,
    );

    expect(html).toContain('tarhan-home-hero');
    expect(html).toContain('Öğretmen Portalı');
    expect(html).toContain('Merhaba, Test');
    expect(html).toContain('is-featured tone-navy');
    expect(html).toContain('Hızlı işlem');
    expect(html).toContain('Plan oluştur');
  });
});
