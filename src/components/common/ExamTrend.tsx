import React, { useState } from 'react';
import type { StudentExamResult } from '../../types';
import {
  calculateExamResultMetrics,
  EXAM_RESULT_SECTIONS,
  LGS_EXAM_SUBJECTS,
} from '../../utils/examResultMetrics';

const options = [EXAM_RESULT_SECTIONS[2], ...EXAM_RESULT_SECTIONS.slice(0, 2), ...LGS_EXAM_SUBJECTS];
const fmt = (value: number) =>
  value.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function ExamTrend({ results }: { results: StudentExamResult[] }) {
  const [metric, setMetric] = useState('total');
  const label = options.find((item) => item.key === metric)?.label;
  const points = [...results].reverse().flatMap((result) => {
    const { sections, subjects } = calculateExamResultMetrics(result.subjects);
    const net =
      metric === 'total' || metric === 'verbal' || metric === 'numeric'
        ? sections[metric].net
        : subjects.find((s) => s.key === metric && s.blankCount !== null)?.net;
    return net == null ? [] : [{ ...result, net }];
  });
  const low = Math.min(0, ...points.map((p) => p.net));
  const high = Math.max(1, ...points.map((p) => p.net));
  const width = Math.max(320, points.length * 94);
  const coords = points.map((p, i) => ({
    x: points.length === 1 ? width / 2 : 48 + (i * (width - 96)) / (points.length - 1),
    y: 32 + (116 * (high - p.net)) / (high - low),
  }));
  return (
    <section className="my-4 min-w-0 rounded-xl border border-blue-100 bg-white p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold text-slate-900">Sınav gelişimi</h3>
        <select
          aria-label="Grafikte gösterilecek net"
          className="rounded-lg border p-2 text-sm"
          value={metric}
          onChange={(e) => setMetric(e.target.value)}
        >
          {options.map((o) => (
            <option key={o.key} value={o.key}>
              {o.label}
            </option>
          ))}
        </select>
      </div>
      <p className="mt-2 text-xs text-slate-600">
        Eskiden yeniye · {points.length} geçerli sonuç · Eksik değerler atlanır.
      </p>
      {points.length < 2 && (
        <p className="mt-2 text-sm">Değişimi görmek için en az iki geçerli sonuç gerekir.</p>
      )}
      {points.length > 0 && (
        <div className="overflow-x-auto">
          <svg
            role="img"
            aria-label={label + ' net gelişimi'}
            viewBox={'0 0 ' + width + ' 194'}
            style={{ minWidth: width, maxHeight: 250 }}
            className="w-full"
          >
            {[32, 90, 148].map((y) => (
              <line key={y} x1="24" x2={width - 24} y1={y} y2={y} stroke="#e2e8f0" />
            ))}
            <polyline
              points={coords.map((p) => p.x + ',' + p.y).join(' ')}
              stroke="#2563eb"
              fill="none"
              strokeWidth="2.5"
            />
            {points.map((p, i) => (
              <g key={p.id} textAnchor="middle" fontSize="12">
                <title>
                  {p.title} · {fmt(p.net)}
                </title>
                <circle
                  cx={coords[i].x}
                  cy={coords[i].y}
                  r="5"
                  fill="#2563eb"
                  stroke="white"
                  strokeWidth="2"
                />
                <text x={coords[i].x} y={coords[i].y - 12} fill="#1e40af" fontWeight="bold">
                  {fmt(p.net)}
                </text>
                <text x={coords[i].x} y="178" fill="#475569">
                  {p.examDate.split('-').reverse().join('.')}
                </text>
              </g>
            ))}
          </svg>
          <details className="text-sm">
            <summary className="cursor-pointer text-blue-800">Sınav adları ve netler</summary>
            {points.map((p) => (
              <p key={p.id}>
                {p.title} · {fmt(p.net)}
              </p>
            ))}
          </details>
        </div>
      )}
    </section>
  );
}
