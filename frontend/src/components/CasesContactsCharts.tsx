import { useMemo, useState } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Text, Tooltip, XAxis, YAxis } from 'recharts';
import { Building2, CalendarRange, Info, Trophy, Users } from 'lucide-react';
import { CasoHanseniase, ContatosResumo } from '../types';
import { number, share, unitKey } from '../utils/format';

// Paleta validada (scripts/validate_palette.js do skill de dataviz): identidade das séries
const COLOR = {
  casos: '#0d9488', // casos novos
  contatos: '#6366f1', // contatos identificados
  avaliados: '#4f46e5', // contatos investigados (avaliados)
  pendentes: '#d97706', // contatos pendentes de avaliação
  semInfo: '#cbd5e1', // sem informação ou outra situação (neutro)
};

const ratio = (part: number, total: number) => total ? (part / total).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) : '—';
const tooltipStyle = { borderRadius: '10px', border: '1px solid #e2e8f0', boxShadow: '0 4px 12px rgb(0 0 0 / 0.05)', fontSize: '13px' };

type UnitRow = {
  key: string; rank: number; unidade: string; municipio: string; estado: string;
  casos: number; contatos: number; avaliados: number; pendentes: number; semInfo: number; statusKnown: boolean;
};

function Legend({ items }: { items: { label: string; color: string }[] }) {
  return <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600" aria-label="Legenda">
    {items.map(item => <li key={item.label} className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: item.color }} aria-hidden="true" />{item.label}</li>)}
  </ul>;
}

function Toggle<T extends string>({ value, options, onChange, label }: { value: T; options: { value: T; label: string }[]; onChange: (value: T) => void; label: string }) {
  return <div className="flex gap-1" role="group" aria-label={label}>
    {options.map(option => <button key={option.value} className="button-secondary" aria-pressed={value === option.value} onClick={() => onChange(option.value)}>{option.label}</button>)}
  </div>;
}

function Tile({ label, value, detail, swatch, icon: Icon }: { label: string; value: string; detail: string; swatch?: string; icon: typeof Users }) {
  return <div className="rounded-xl border border-slate-200/80 p-4">
    <div className="flex items-center justify-between gap-2">
      <span className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-slate-500">{swatch && <span className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: swatch }} aria-hidden="true" />}{label}</span>
      <Icon size={17} className="shrink-0 text-slate-400" aria-hidden="true" />
    </div>
    <p className="mt-2 break-words text-2xl font-semibold tracking-tight tabular-nums text-slate-800">{value}</p>
    <p className="mt-1 text-xs leading-relaxed text-slate-500">{detail}</p>
  </div>;
}

export function CasesContactsCharts({ casosNovos, cases, contacts, selectedUnit, onSelectUnit }: {
  casosNovos: number;
  cases: CasoHanseniase[];
  contacts: ContatosResumo | null;
  selectedUnit: string;
  onSelectUnit: (unidade: string, municipio: string, estado: string) => void;
}) {
  const [cumulative, setCumulative] = useState(false);
  const [unitView, setUnitView] = useState<'comparar' | 'situacao'>('comparar');
  const [showAll, setShowAll] = useState(false);
  const data = contacts?.disponivel ? contacts : null;

  // Casos novos e contatos por UBS (nome + localidade + UF), ordenados por contatos identificados
  const units = useMemo<UnitRow[]>(() => {
    const rows = new Map<string, Omit<UnitRow, 'rank'>>();
    const empty = (unidade: string, municipio: string, estado: string) => ({
      key: unitKey(unidade, municipio, estado), unidade, municipio, estado,
      casos: 0, contatos: 0, avaliados: 0, pendentes: 0, semInfo: 0, statusKnown: false,
    });
    cases.forEach(row => {
      if (!row.unidade?.trim()) return;
      const key = unitKey(row.unidade, row.municipio, row.estado);
      const unit = rows.get(key) ?? empty(row.unidade, row.municipio ?? '', row.estado ?? '');
      unit.casos += row.casos_novos;
      rows.set(key, unit);
    });
    (data?.por_unidade ?? []).forEach(item => {
      if (!item.unidade) return;
      const key = unitKey(item.unidade, item.municipio, item.estado);
      const unit = rows.get(key) ?? empty(item.unidade, item.municipio ?? '', item.estado ?? '');
      Object.assign(unit, {
        contatos: item.total, avaliados: item.avaliados ?? 0, pendentes: item.pendentes ?? 0,
        semInfo: (item.sem_informacao ?? 0) + (item.outra_situacao ?? 0),
        statusKnown: Boolean(data?.avaliacao_disponivel) && item.sem_informacao !== null && item.sem_informacao < item.total,
      });
      rows.set(key, unit);
    });
    return [...rows.values()]
      .sort((a, b) => b.contatos - a.contatos || b.casos - a.casos || a.unidade.localeCompare(b.unidade))
      .map((unit, index) => ({ ...unit, rank: index + 1 }));
  }, [cases, data]);

  const series = useMemo(() => {
    if (!data?.comparativo_periodo) return [];
    let casos = 0; let contatos = 0;
    return data.comparativo_periodo.map(row => {
      casos += row.casos_novos; contatos += row.contatos;
      return cumulative ? { periodo: row.periodo, casos_novos: casos, contatos } : row;
    });
  }, [data, cumulative]);

  const header = <div className="max-w-3xl">
    <p className="eyebrow mb-1">Casos novos e contatos</p>
    <h2 id="cases-contacts-title" className="section-title flex items-center gap-2"><Users size={21} className="text-teal-700" />Casos novos × contatos identificados</h2>
    <p className="mt-2 text-sm leading-relaxed text-slate-500">São indicadores diferentes: <strong className="font-semibold text-slate-700">casos novos</strong> são diagnósticos de hanseníase; <strong className="font-semibold text-slate-700">contatos</strong> são pessoas que convivem com esses casos e devem ser examinadas pela equipe. Os valores aparecem lado a lado e nunca são somados.</p>
  </div>;

  if (!data) {
    return <section className="panel p-5 sm:p-6" aria-labelledby="cases-contacts-title">
      {header}
      <p className="mt-4 rounded-xl bg-slate-50 px-4 py-3 text-sm leading-relaxed text-slate-600">A planilha importada não tem aba de contatos. Os gráficos comparativos aparecem quando a aba <strong>Contatos</strong> for incluída (veja a seção de contatos acima).</p>
    </section>;
  }

  const aggregate = data.modo === 'agregado';
  // Sem situação de avaliação, a visão "Investigação" não tem o que mostrar
  const unitChartView = aggregate ? 'comparar' : unitView;
  const statusKnown = data.avaliacao_disponivel && data.sem_informacao !== null && data.sem_informacao < data.total;
  const leader = units.find(unit => unit.contatos > 0);
  const tied = leader ? units.filter(unit => unit.contatos === leader.contatos).length : 0;
  const withoutUnit = data.por_unidade.filter(item => !item.unidade).reduce((sum, item) => sum + item.total, 0);
  const casesWithoutContacts = units.filter(unit => unit.casos > 0 && unit.contatos === 0).length;
  const chartUnits = showAll ? units : units.slice(0, 10);
  const longestName = Math.max(0, ...chartUnits.map(unit => unit.unidade.length + 4));
  const rowHeight = Math.max(40, Math.ceil(longestName / 26) * 16 + 20);
  const unitChartHeight = Math.max(220, chartUnits.length * rowHeight + 40);
  const selectUnit = (unit?: UnitRow) => { if (unit && unit.unidade !== selectedUnit) onSelectUnit(unit.unidade, unit.municipio, unit.estado); };

  const unitTooltip = ({ active, payload }: { active?: boolean; payload?: { payload?: UnitRow }[] }) => {
    const unit = active ? payload?.[0]?.payload : undefined;
    if (!unit) return null;
    return <div style={tooltipStyle} className="bg-white px-3 py-2">
      <p className="font-semibold text-slate-700">{unit.rank}º · {unit.unidade}</p>
      <p className="text-xs text-slate-500">{[unit.municipio, unit.estado].filter(Boolean).join(' · ')}</p>
      <dl className="mt-1.5 grid grid-cols-[auto_auto] gap-x-4 gap-y-0.5 text-xs text-slate-600">
        <dt>Casos novos</dt><dd className="text-right font-semibold tabular-nums">{number(unit.casos)}</dd>
        <dt>Contatos identificados</dt><dd className="text-right font-semibold tabular-nums">{number(unit.contatos)}</dd>
        <dt>Investigados (avaliados)</dt><dd className="text-right tabular-nums">{unit.statusKnown ? `${number(unit.avaliados)} (${share(unit.avaliados, unit.contatos)})` : '—'}</dd>
        <dt>Pendentes</dt><dd className="text-right tabular-nums">{unit.statusKnown ? number(unit.pendentes) : '—'}</dd>
        <dt>Sem inf. / outra</dt><dd className="text-right tabular-nums">{aggregate ? '—' : number(unit.semInfo)}</dd>
      </dl>
      {unit.unidade !== selectedUnit && <p className="mt-1.5 text-[11px] text-teal-700">Clique para analisar esta UBS</p>}
    </div>;
  };

  return <section className="panel overflow-hidden" aria-labelledby="cases-contacts-title">
    <div className="p-5 sm:p-6">{header}</div>

    <div className="grid gap-4 px-5 sm:grid-cols-2 sm:px-6 xl:grid-cols-4">
      <Tile label="Casos novos" swatch={COLOR.casos} icon={CalendarRange} value={number(casosNovos)} detail="Diagnósticos no recorte." />
      <Tile label="Contatos identificados" swatch={COLOR.contatos} icon={Users} value={number(data.total)}
        detail={aggregate ? 'Total informado na coluna de contatos da planilha; não identifica pessoas.' : `${number(data.pessoas_distintas ?? 0)} pessoas distintas · ${ratio(data.total, data.casos_com_contatos ?? 0)} contatos por caso com contatos registrados.`} />
      <Tile label="Contatos investigados" swatch={COLOR.avaliados} icon={Users} value={statusKnown ? number(data.avaliados ?? 0) : '—'}
        detail={statusKnown ? `${share(data.avaliados ?? 0, data.total)} dos contatos identificados foram avaliados · ${number(data.pendentes ?? 0)} pendentes.` : aggregate ? 'Sem a aba Contatos, a planilha não informa quais contatos já foram avaliados.' : 'A situação da avaliação não está informada na base.'} />
      <Tile label="UBS com mais contatos" icon={Trophy} value={leader ? leader.unidade : '—'}
        detail={leader ? `${number(leader.contatos)} contatos (${share(leader.contatos, data.total)} do recorte)${tied > 1 ? ` · empate com ${tied - 1} UBS` : ''}.` : 'Nenhum contato com UBS informada.'} />
    </div>

    <div className="mt-6 grid gap-0 border-t border-slate-100 xl:grid-cols-2">
      {/* Comparação por período */}
      <div className="flex min-w-0 flex-col p-5 sm:p-6 xl:border-r xl:border-slate-100">
        <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
          <div><p className="eyebrow mb-1">Evolução temporal</p><h3 className="text-sm font-semibold text-slate-700">{cumulative ? 'Casos novos e contatos acumulados' : 'Casos novos e contatos por período'}</h3></div>
          <Toggle label="Visualização por período" value={cumulative ? 'acumulado' : 'periodo'} onChange={value => setCumulative(value === 'acumulado')}
            options={[{ value: 'periodo', label: 'Por período' }, { value: 'acumulado', label: 'Acumulado' }]} />
        </div>
        <Legend items={[{ label: 'Casos novos', color: COLOR.casos }, { label: 'Contatos identificados', color: COLOR.contatos }]} />
        {data.comparativo_periodo === null
          ? <p className="mt-4 rounded-xl bg-slate-50 px-4 py-3 text-sm text-slate-600">A aba de casos não tem <code>id_caso</code>: sem o vínculo, não é possível distribuir os contatos pelos períodos dos casos.</p>
          : !series.length
            ? <p role="status" className="mt-4 text-sm text-slate-500">Sem registros temporais para os filtros selecionados.</p>
            : <div className="mt-3 h-[300px] min-w-0" role="img" aria-label={`Gráfico de barras agrupadas: casos novos e contatos identificados em ${series.length} períodos`}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={series} margin={{ top: 5, right: 10, left: -10, bottom: 0 }} barGap={2} barCategoryGap="22%">
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                  <XAxis dataKey="periodo" stroke="#94a3b8" fontSize={11} tickFormatter={value => String(value).split('-').reverse().join('/')} tickMargin={8} axisLine={false} tickLine={false} />
                  <YAxis allowDecimals={false} stroke="#94a3b8" fontSize={11} axisLine={false} tickLine={false} />
                  <Tooltip cursor={{ fill: '#f8fafc' }} contentStyle={tooltipStyle} labelStyle={{ color: '#475569', fontWeight: 600, marginBottom: '2px' }}
                    labelFormatter={value => String(value).split('-').reverse().join('/')}
                    formatter={(value: number, name: string) => [number(value), name]} />
                  <Bar dataKey="casos_novos" name="Casos novos" fill={COLOR.casos} radius={[4, 4, 0, 0]} maxBarSize={28} isAnimationActive={false} />
                  <Bar dataKey="contatos" name="Contatos identificados" fill={COLOR.contatos} radius={[4, 4, 0, 0]} maxBarSize={28} isAnimationActive={false} />
                </BarChart>
              </ResponsiveContainer>
            </div>}
        <p className="mt-3 text-xs leading-relaxed text-slate-500">Cada contato é contado no mês de notificação do caso vinculado.{data.contatos_sem_periodo > 0 && (data.contatos_sem_periodo === 1 ? ' 1 contato sem caso correspondente na base fica fora deste gráfico.' : ` ${number(data.contatos_sem_periodo)} contatos sem caso correspondente na base ficam fora deste gráfico.`)} Intervalos sem registros não são preenchidos com zero.</p>
      </div>

      {/* Contatos por UBS */}
      <div className="flex min-w-0 flex-col border-t border-slate-100 p-5 sm:p-6 xl:border-t-0">
        <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
          <div><p className="eyebrow mb-1">Distribuição territorial</p><h3 className="flex items-center gap-1.5 text-sm font-semibold text-slate-700"><Building2 size={15} className="text-slate-400" aria-hidden="true" />{unitChartView === 'comparar' ? 'Casos novos e contatos por UBS' : 'Situação da investigação dos contatos por UBS'}</h3></div>
          {!aggregate && <Toggle label="Visualização por UBS" value={unitView} onChange={setUnitView}
            options={[{ value: 'comparar', label: 'Casos × contatos' }, { value: 'situacao', label: 'Investigação' }]} />}
        </div>
        <Legend items={unitChartView === 'comparar'
          ? [{ label: 'Casos novos', color: COLOR.casos }, { label: 'Contatos identificados', color: COLOR.contatos }]
          : [{ label: 'Investigados (avaliados)', color: COLOR.avaliados }, { label: 'Pendentes', color: COLOR.pendentes }, { label: 'Sem informação / outra', color: COLOR.semInfo }]} />
        {!units.length
          ? <p className="mt-4 rounded-xl bg-slate-50 px-4 py-3 text-sm text-slate-600">A base deste recorte não identifica UBS. Informe a coluna <code>unidade</code> para comparar as unidades.</p>
          : <div className="mt-3 overflow-x-auto" role="region" aria-label="Gráfico de contatos por UBS" tabIndex={0}>
            <div className="min-w-[480px]" style={{ height: unitChartHeight }} role="img" aria-label={`Barras horizontais por UBS, ordenadas por contatos identificados. Maior: ${leader?.unidade ?? 'nenhuma'}.`}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartUnits} layout="vertical" margin={{ top: 4, right: 16, left: 0, bottom: 4 }} barGap={2} barCategoryGap="24%">
                  <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#f1f5f9" />
                  <XAxis type="number" allowDecimals={false} stroke="#94a3b8" fontSize={11} axisLine={false} tickLine={false} />
                  <YAxis type="category" dataKey="key" width={200} interval={0} axisLine={false} tickLine={false}
                    tick={({ x, y, payload }) => {
                      const unit = chartUnits.find(item => item.key === payload.value);
                      return <Text x={Number(x) - 10} y={y} width={180} textAnchor="end" verticalAnchor="middle" fontSize={12}
                        fill={unit?.unidade === selectedUnit ? '#0f766e' : '#475569'} fontWeight={unit && unit.rank <= 3 && unit.contatos > 0 ? 600 : 400}>
                        {unit ? `${unit.rank}º ${unit.unidade}` : ''}
                      </Text>;
                    }} />
                  <Tooltip cursor={{ fill: '#f8fafc' }} content={unitTooltip} />
                  {unitChartView === 'comparar' ? <>
                    <Bar dataKey="casos" name="Casos novos" fill={COLOR.casos} radius={[0, 4, 4, 0]} maxBarSize={14} isAnimationActive={false} className="cursor-pointer" onClick={(entry: { payload?: UnitRow }) => selectUnit(entry.payload)} />
                    <Bar dataKey="contatos" name="Contatos identificados" fill={COLOR.contatos} radius={[0, 4, 4, 0]} maxBarSize={14} isAnimationActive={false} className="cursor-pointer" onClick={(entry: { payload?: UnitRow }) => selectUnit(entry.payload)} />
                  </> : <>
                    <Bar dataKey="avaliados" stackId="situacao" name="Investigados (avaliados)" fill={COLOR.avaliados} stroke="#fff" strokeWidth={1} maxBarSize={20} isAnimationActive={false} className="cursor-pointer" onClick={(entry: { payload?: UnitRow }) => selectUnit(entry.payload)} />
                    <Bar dataKey="pendentes" stackId="situacao" name="Pendentes" fill={COLOR.pendentes} stroke="#fff" strokeWidth={1} maxBarSize={20} isAnimationActive={false} className="cursor-pointer" onClick={(entry: { payload?: UnitRow }) => selectUnit(entry.payload)} />
                    <Bar dataKey="semInfo" stackId="situacao" name="Sem informação / outra" fill={COLOR.semInfo} stroke="#fff" strokeWidth={1} radius={[0, 4, 4, 0]} maxBarSize={20} isAnimationActive={false} className="cursor-pointer" onClick={(entry: { payload?: UnitRow }) => selectUnit(entry.payload)} />
                  </>}
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 text-xs leading-relaxed text-slate-500">
          <p className="max-w-xl">Ordem: contatos identificados (desempate por casos novos). Clique em uma barra para analisar a UBS.{casesWithoutContacts > 0 && (casesWithoutContacts === 1 ? ' 1 UBS com casos novos não tem contatos registrados.' : ` ${casesWithoutContacts} UBS com casos novos não têm contatos registrados.`)}{withoutUnit > 0 && (withoutUnit === 1 ? ' 1 contato sem UBS informada não aparece aqui.' : ` ${number(withoutUnit)} contatos sem UBS informada não aparecem aqui.`)}{unitChartView === 'situacao' && !data.avaliacao_disponivel && ' A base não informa a situação da avaliação.'}{aggregate && ' A planilha informa só o total de contatos, sem a situação da investigação.'}</p>
          {units.length > 10 && <button className="button-secondary" aria-expanded={showAll} onClick={() => setShowAll(!showAll)}>{showAll ? 'Mostrar 10 UBS' : `Ver todas as ${units.length} UBS`}</button>}
        </div>
      </div>
    </div>

    {units.length > 0 && <details className="border-t border-slate-100 px-5 py-4 text-sm sm:px-6">
      <summary className="cursor-pointer text-xs font-semibold text-slate-600"><Info size={13} className="mr-1 inline" aria-hidden="true" />Ver os dados por UBS em tabela</summary>
      <div className="mt-3 overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 text-xs text-slate-500"><tr><th className="px-3 py-2">#</th><th className="px-3 py-2">UBS</th><th className="px-3 py-2 text-right">Casos novos</th><th className="px-3 py-2 text-right">Contatos</th><th className="px-3 py-2 text-right">Contatos por caso</th><th className="px-3 py-2 text-right">Investigados</th><th className="px-3 py-2 text-right">Pendentes</th><th className="px-3 py-2 text-right">Sem inf. / outra</th></tr></thead>
          <tbody className="divide-y divide-slate-100">{units.map(unit => <tr key={unit.key}>
            <td className="px-3 py-2 tabular-nums text-slate-500">{unit.rank}º</td>
            <td className="px-3 py-2"><span className="font-medium text-slate-800">{unit.unidade}</span><span className="block text-xs text-slate-500">{[unit.municipio, unit.estado].filter(Boolean).join(' · ')}</span></td>
            <td className="px-3 py-2 text-right tabular-nums">{number(unit.casos)}</td>
            <td className="px-3 py-2 text-right font-semibold tabular-nums">{number(unit.contatos)}</td>
            <td className="px-3 py-2 text-right tabular-nums text-slate-600">{ratio(unit.contatos, unit.casos)}</td>
            <td className="px-3 py-2 text-right tabular-nums text-slate-600">{unit.statusKnown ? `${number(unit.avaliados)} (${share(unit.avaliados, unit.contatos)})` : '—'}</td>
            <td className="px-3 py-2 text-right tabular-nums text-slate-600">{unit.statusKnown ? number(unit.pendentes) : '—'}</td>
            <td className="px-3 py-2 text-right tabular-nums text-slate-600">{aggregate ? '—' : number(unit.semInfo)}</td>
          </tr>)}</tbody>
        </table>
      </div>
      <p className="mt-2 text-xs text-slate-500">"Contatos por caso" divide os contatos da UBS pelos casos novos da UBS no recorte; serve para comparar unidades, não é um indicador oficial.</p>
    </details>}
  </section>;
}
