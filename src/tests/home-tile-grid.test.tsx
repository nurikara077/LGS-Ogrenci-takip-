import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {describe, expect, it} from 'vitest';
import {BookOpen, Calendar, CheckCircle2, TrendingUp} from 'lucide-react';
import {HomeTileGrid} from '../components/common/HomeTileGrid';

describe('home tile grid', () => {
  it('renders the personalised greeting, status chips and a featured tile', () => {
    const html = renderToStaticMarkup(
      <HomeTileGrid
        eyebrow="Öğrenci Portalı"
        title="Merhaba, Eren 👋"
        subtitle="18 Ekim 2026 Cumartesi"
        aside={<span className="tarhan-home-chip"><strong>2</strong> bugünkü görev</span>}
        onNavigate={() => {}}
        items={[
          {
            tab: 'student-tasks',
            title: 'Ödevlerim',
            detail: '1/2 görev tamamlandı',
            description: 'Bugünün görevlerini gör.',
            Icon: CheckCircle2,
            featured: true,
            badge: {label: 'Bugün', tone: 'navy'},
            progress: 50,
            cta: 'Görevlerime git',
          },
          {
            tab: 'student-resources',
            title: 'Kaynaklarım',
            Icon: BookOpen,
            tone: 'green',
            badge: {label: '25 kitap', tone: 'green'},
          },
        ]}
      />,
    );

    expect(html).toContain('Öğrenci Portalı');
    expect(html).toContain('Merhaba, Eren');
    expect(html).toContain('18 Ekim 2026 Cumartesi');
    expect(html).toContain('2</strong> bugünkü görev');
    expect(html).toContain('tarhan-home-tile is-featured');
    expect(html).toContain('width:50%');
    expect(html).toContain('Görevlerime git');
    expect(html).toContain('25 kitap');
    expect(html.match(/type="button"/g)).toHaveLength(2);
  });

  it('falls back to the Tarhan360 heading when no greeting is supplied', () => {
    const html = renderToStaticMarkup(
      <HomeTileGrid
        subtitle="Öğretmen Portalı"
        onNavigate={() => {}}
        items={[{tab: 'teacher-planner', title: 'Ödev Planla', Icon: CheckCircle2}]}
      />,
    );

    expect(html).toContain('<h1>Tarhan360</h1>');
    expect(html).not.toContain('is-featured');
    expect(html).not.toContain('tarhan-home-hero-aside');
  });

  it('spans the featured tile across the full row when there are four items', () => {
    const html = renderToStaticMarkup(
      <HomeTileGrid
        subtitle="Öğrenci Portalı"
        onNavigate={() => {}}
        items={[
          {tab: 'tasks', title: 'Ödevlerim', Icon: CheckCircle2, featured: true, progress: 50},
          {tab: 'weekly', title: 'Haftalık Programım', Icon: Calendar},
          {tab: 'resources', title: 'Kaynaklarım', Icon: BookOpen},
          {tab: 'performance', title: 'Performansım', Icon: TrendingUp},
        ]}
      />,
    );

    expect(html).toContain('tarhan-home-tiles tarhan-home-tiles--4');
  });
});
