import React from 'react';
import { BarChart, Bar, XAxis, YAxis, ResponsiveContainer, Tooltip, LabelList } from 'recharts';
import { CasoHanseniase } from '../types';

const FORMS = [
  { key: 'indeterminada', label: 'Indeterminada' },
  { key: 'tuberculose', label: 'Tuberculoide' },
  { key: 'dimorfa', label: 'Dimorfa' },
  { key: 'virchowiana', label: 'Virchowiana' },
  { key: 'neural_pura', label: 'Neural Pura' },
] as const;

export const ClinicalFormsChart: React.FC<{ cases: CasoHanseniase[] }> = ({ cases }) => {
  const chartData = FORMS.map(({ key, label }) => ({
    label,
    value: cases.reduce((sum, row) => sum + (row[key] ?? 0), 0),
  }));
  const total = chartData.reduce((sum, d) => sum + d.value, 0);
  const missingNeural = cases.length > 0 && !cases.some(row => row.neural_pura != null);

  return (
    <div className="panel p-5">
      <h3 className="text-sm font-semibold text-slate-700 mb-4">Formas Clínicas</h3>
      {total === 0 ? (
        <p className="text-sm text-slate-500">Sem formas clínicas informadas neste recorte.</p>
      ) : (
        <ResponsiveContainer width="100%" height={220}>
          <BarChart data={chartData} layout="vertical" margin={{ right: 40 }}>
            <XAxis type="number" hide allowDecimals={false} />
            <YAxis type="category" dataKey="label" width={100} tick={{ fontSize: 12, fill: '#64748b' }} axisLine={false} tickLine={false} />
            <Tooltip
              formatter={(value: number) => [value.toLocaleString('pt-BR'), 'Casos']}
              contentStyle={{ borderRadius: '10px', border: '1px solid #e2e8f0', fontSize: '13px' }}
            />
            <Bar dataKey="value" fill="#0f766e" radius={[0, 6, 6, 0]} isAnimationActive={false}>
              <LabelList dataKey="value" position="right" fontSize={12} fill="#334155" />
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      )}
      {missingNeural && <p className="mt-3 text-xs text-slate-500">Neural Pura não informada neste recorte (coluna neural_pura ausente ou vazia).</p>}
    </div>
  );
};
