import { useMemo, useState } from 'react';
import { ArrowUpRight, Building2, Trophy } from 'lucide-react';
import { CasoHanseniase, ContatosResumo } from '../types';
import { number, share, unitKey } from '../utils/format';


// value null = dado não informado; é exibido como "—", nunca como zero
function Indicator({ label, value, note }: { label: string; value: number | null; note?: string }) {
  return <div className="rounded-xl border border-slate-200/80 px-3 py-2">
    <dt className="text-xs text-slate-500">{label}</dt>
    <dd className="mt-1 text-xl font-semibold tabular-nums text-slate-900">{value === null ? '—' : number(value)}</dd>
    {note && <dd className="text-[11px] leading-snug text-slate-500">{note}</dd>}
  </div>;
}

export function UnitPriorities({ cases, contacts, onSelect }: { cases: CasoHanseniase[]; contacts: ContatosResumo | null; onSelect: (unit: string, city: string, state: string) => void }) {
  const [selectedOrder, setOrder] = useState('volume');
  const [showAll, setShowAll] = useState(false);
  const available = contacts?.disponivel ? contacts : null;
  // Sem aba de contatos, o critério "contatos" deixa de existir e volta para casos novos
  const order = selectedOrder === 'contacts' && !available ? 'volume' : selectedOrder;
  const contactsByUnit = useMemo(() => new Map((available?.por_unidade ?? []).filter(item => item.unidade).map(item => [unitKey(item.unidade ?? '', item.municipio, item.estado), item])), [available]);
  // Posição de cada UBS em número de contatos (empates dividem a posição). Só UBS com contatos recebem posição.
  const contactRank = useMemo(() => {
    const totals = [...contactsByUnit.values()].map(item => item.total).filter(total => total > 0);
    return new Map([...contactsByUnit].filter(([, item]) => item.total > 0).map(([key, item]) => [key, 1 + totals.filter(total => total > item.total).length]));
  }, [contactsByUnit]);
  const units = useMemo(() => {
    const grouped = new Map<string, { name: string; city: string; state: string; cases: number; neural: number | null; children: boolean; grade2: boolean }>();
    cases.forEach(row => {
      if (!row.unidade?.trim()) return;
      const key = unitKey(row.unidade, row.municipio, row.estado);
      const unit = grouped.get(key) ?? { name: row.unidade, city: row.municipio, state: row.estado, cases: 0, neural: null, children: false, grade2: false };
      unit.cases += row.casos_novos;
      if (row.neural_pura != null) unit.neural = (unit.neural ?? 0) + row.neural_pura;
      unit.children ||= row.tem_menor_15 === true || (row.menores_de_15 ?? 0) > 0;
      unit.grade2 ||= row.tem_grau_2 === true || (row.grau_incapacidade_2 ?? 0) > 0 || row.grau_incapacidade === 2;
      grouped.set(key, unit);
    });
    // Neural Pura nunca entra na ordem; contatos só ordenam quando o critério "contatos" é escolhido
    const contactTotal = (unit: { name: string; city: string; state: string }) => contactsByUnit.get(unitKey(unit.name, unit.city, unit.state))?.total ?? 0;
    return [...grouped.values()].sort((a, b) => (order === 'signals' ? Number(b.children) + Number(b.grade2) - Number(a.children) - Number(a.grade2) : 0)
      || (order === 'contacts' ? contactTotal(b) - contactTotal(a) : 0)
      || b.cases - a.cases || a.name.localeCompare(b.name));
  }, [cases, order, contactsByUnit]);
  const linked = units.reduce((sum, unit) => sum + (contactsByUnit.get(unitKey(unit.name, unit.city, unit.state))?.total ?? 0), 0);
  const unlinked = available ? available.total - linked : 0;
  const missing = cases.filter(row => !row.unidade?.trim()).reduce((sum, row) => sum + row.casos_novos, 0);
  const visible = showAll ? units : units.slice(0, 5);
  return <section className="panel overflow-hidden" aria-labelledby="unit-priorities-title">
    <div className="flex flex-wrap items-start justify-between gap-4 p-5 sm:p-6">
      <div className="max-w-2xl"><p className="eyebrow mb-1">Apoio à decisão municipal</p><h2 id="unit-priorities-title" className="section-title flex items-center gap-2"><Building2 size={21} className="text-teal-700" />Quais UBS analisar primeiro?</h2><p className="mt-2 text-sm leading-relaxed text-slate-500">Uma fila de análise para a gestão: compare o volume, confira os sinais informados e abra o recorte da unidade para discutir a distribuição de recursos.</p></div>
      <label className="text-xs font-medium text-slate-500">Ordenar unidades por<select aria-label="Ordenar unidades por" value={order} onChange={event => setOrder(event.target.value)} className="mt-1 block rounded-lg border border-slate-200 bg-white p-2 text-sm text-slate-700"><option value="volume">Maior volume de casos novos</option><option value="signals">Mais tipos de sinais registrados</option>{available && <option value="contacts">Mais contatos identificados</option>}</select></label>
    </div>
    <div className="mx-5 mb-4 rounded-xl bg-teal-50 px-4 py-3 text-xs leading-relaxed text-teal-900 sm:mx-6">Critério transparente: {order === 'volume' ? 'casos novos em ordem decrescente.' : order === 'signals' ? 'presença de menores de 15 anos e de grau 2 (até dois tipos); desempate por casos novos.' : 'contatos identificados em ordem decrescente; desempate por casos novos. Contatos não são casos: esta ordem mostra onde está a maior demanda de investigação de contatos.'} {order === 'contacts' ? <>Neural Pura é exibida para análise e <strong>não altera a ordem</strong>.</> : <>Neural Pura e contatos são exibidos para análise e <strong>não alteram a ordem</strong>; para ordenar por contatos, escolha esse critério.</>} Esta ordem organiza a revisão da equipe; não é uma classificação validada de risco ou uma indicação automática de recursos.{!!available?.filtros_nao_aplicados.length && ` Atenção: os contatos não seguem os filtros de ${available.filtros_nao_aplicados.join(', ')}.`}</div>
    <div className="divide-y divide-slate-100">{visible.map((unit, index) => {
      const own = contactsByUnit.get(unitKey(unit.name, unit.city, unit.state));
      const noStatus = !own || !available?.avaliacao_disponivel || own.sem_informacao === null || own.sem_informacao === own.total;
      const rank = contactRank.get(unitKey(unit.name, unit.city, unit.state));
      return <article key={unitKey(unit.name, unit.city, unit.state)} className="px-5 py-5 sm:px-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex gap-3"><span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-xs font-bold text-slate-500">{index + 1}</span><div><h3 className="flex flex-wrap items-center gap-2 font-semibold text-slate-800">{unit.name}{rank !== undefined && rank <= 3 && <span className="inline-flex items-center gap-1 rounded-full border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-[11px] font-semibold text-indigo-800" title="Posição entre as UBS do recorte pelo número de contatos identificados"><Trophy size={11} aria-hidden="true" />{rank}º em contatos</span>}</h3><p className="mt-1 text-xs text-slate-500">{unit.city} · {unit.state || 'UF ausente'}</p></div></div>
          <button className="button-secondary" onClick={() => onSelect(unit.name, unit.city, unit.state)}>Analisar UBS <ArrowUpRight size={14} /></button>
        </div>
        <div className="mt-4 grid gap-3 lg:grid-cols-5">
          <div className="lg:col-span-2"><p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-slate-500">Casos confirmados</p><dl className="grid grid-cols-2 gap-2">
            <Indicator label="Casos novos de hanseníase" value={unit.cases} />
            <Indicator label="Casos de Neural Pura" value={unit.neural} note={unit.neural === null ? 'Não informado na planilha' : undefined} />
          </dl></div>
          <div className="lg:col-span-3"><p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-slate-500">Contatos domiciliares (não são casos)</p><dl className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            <Indicator label="Contatos identificados" value={own?.total ?? null} note={!available ? 'Planilha sem contatos informados' : !own ? 'Nenhum contato registrado' : rank !== undefined ? `${rank}º entre as UBS com contatos` : undefined} />
            <Indicator label="Contatos investigados" value={noStatus ? null : own.avaliados} note={!own ? undefined : noStatus ? (available?.modo === 'agregado' ? 'A planilha informa só o total' : 'Avaliação não informada') : `${share(own.avaliados ?? 0, own.total)} dos contatos da UBS`} />
            <Indicator label="Pendentes de avaliação" value={noStatus ? null : own.pendentes} note={!own || noStatus ? undefined : (own.sem_informacao ?? 0) + (own.outra_situacao ?? 0) > 0 ? `${number(own.sem_informacao ?? 0)} sem informação · ${number(own.outra_situacao ?? 0)} outra situação` : undefined} />
          </dl></div>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2">{unit.children && <span className="rounded-full bg-amber-50 px-2 py-1 text-xs text-amber-900">Menores de 15: presença</span>}{unit.grade2 && <span className="rounded-full bg-orange-50 px-2 py-1 text-xs text-orange-900">Grau 2: presença</span>}{!unit.children && !unit.grade2 && <span className="text-xs text-slate-500">Sem esses sinais informados no recorte</span>}<span className="text-xs text-slate-500">· Pauta para revisão: conferir registros, distribuição temporal e capacidade de atendimento da unidade.</span></div>
      </article>;
    })}</div>
    {!units.length && <p className="px-6 py-5 text-sm text-slate-500">A base deste recorte não identifica UBS. Importe uma planilha com a coluna unidade para habilitar a comparação.</p>}
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 px-6 py-4 text-xs leading-relaxed text-slate-500"><p>{units.length} unidades por nome + localidade + UF. {missing > 0 && `${number(missing)} casos novos sem unidade informada. `}{unlinked > 0 && `${number(unlinked)} contatos do recorte não correspondem a nenhuma UBS desta lista (veja a seção de contatos). `}Sinais indicam presença, não contagem de pessoas; ausência de informação não confirma ausência de casos.</p>{units.length > 5 && <button className="button-secondary" aria-expanded={showAll} onClick={() => setShowAll(!showAll)}>{showAll ? 'Mostrar menos UBS' : 'Ver todas as UBS'}</button>}</div>
  </section>;
}
