import { useMemo, useState } from 'react';
import { AlertCircle, ArrowUpRight, CheckCircle2, CircleDot, Clock, HelpCircle, Search, Trophy, Users } from 'lucide-react';
import { ContatosResumo, SituacaoAvaliacao } from '../types';
import { number, share } from '../utils/format';


const STATUS: Record<SituacaoAvaliacao, { label: string; badge: string; icon: typeof Clock; iconColor: string }> = {
  avaliado: { label: 'Avaliado', badge: 'border-teal-200 bg-teal-50 text-teal-800', icon: CheckCircle2, iconColor: 'text-teal-700' },
  pendente: { label: 'Pendente', badge: 'border-amber-200 bg-amber-50 text-amber-900', icon: Clock, iconColor: 'text-amber-700' },
  outra: { label: 'Outra situação', badge: 'border-slate-200 bg-slate-100 text-slate-700', icon: CircleDot, iconColor: 'text-slate-500' },
  sem_informacao: { label: 'Sem informação', badge: 'border-dashed border-slate-300 bg-white text-slate-500', icon: HelpCircle, iconColor: 'text-slate-400' },
};

function StatusBadge({ status, original }: { status: SituacaoAvaliacao; original?: string | null }) {
  const config = STATUS[status];
  return <span title={original ? `Na planilha: ${original}` : undefined} className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2 py-0.5 text-xs font-medium ${config.badge}`}>
    <config.icon size={12} aria-hidden="true" />{status === 'outra' && original ? original : config.label}
  </span>;
}

export function ContactMonitoring({ data, selectedUnit, onSelectUnit }: {
  data: ContatosResumo | null;
  selectedUnit: string;
  onSelectUnit: (unidade: string, municipio: string, estado: string) => void;
}) {
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<'' | SituacaoAvaliacao>('');
  const [showAllUnits, setShowAllUnits] = useState(false);
  const [showAllContacts, setShowAllContacts] = useState(false);

  const contacts = data?.disponivel ? data.contatos : [];
  const matches = useMemo(() => {
    const term = search.trim().toLowerCase();
    return contacts.filter(row => (!status || row.avaliacao === status)
      && (!term || row.id_contato.toLowerCase().includes(term) || row.id_caso.toLowerCase().includes(term)));
  }, [contacts, search, status]);

  if (!data) return null;
  const aggregate = data.disponivel && data.modo === 'agregado';

  const header = <div className="max-w-3xl">
    <p className="eyebrow mb-1">Vigilância de contatos domiciliares</p>
    <h2 id="contacts-title" className="section-title flex items-center gap-2"><Users size={21} className="text-teal-700" />Contatos dos casos diagnosticados</h2>
    <p className="mt-2 text-sm leading-relaxed text-slate-500">{aggregate ? 'Pessoas que convivem com os casos e devem ser examinadas pela equipe.' : 'Pessoas que convivem com os casos, registradas por código anonimizado para avaliação e acompanhamento.'} <strong className="font-semibold text-slate-700">Contatos não são casos confirmados</strong> e não entram nos indicadores de casos.</p>
    {selectedUnit && <p className="mt-3 inline-flex rounded-full bg-teal-50 px-3 py-1 text-xs font-medium text-teal-800">Somente contatos da unidade selecionada: {selectedUnit}</p>}
  </div>;

  if (!data.disponivel) {
    return <section className="panel p-5 sm:p-6" aria-labelledby="contacts-title">
      {header}
      <p className="mt-4 rounded-xl bg-slate-50 px-4 py-3 text-sm leading-relaxed text-slate-600">A planilha importada não tem uma aba de contatos. Para acompanhar os contatos, inclua a aba <strong>Contatos</strong> com <code>id_contato</code>, <code>id_caso</code>, <code>unidade</code> e <code>situacao_avaliacao</code>, e a coluna <code>id_caso</code> na aba de casos.</p>
    </section>;
  }

  // Sem nenhuma situação informada, avaliados e pendentes são desconhecidos, e não zero
  // missing null = base agregada, sem situação de avaliação
  const unknown = (total: number, missing: number | null) => !data.avaliacao_disponivel || missing === null || (total > 0 && missing === total);
  const noStatus = unknown(data.total, data.sem_informacao);
  const noStatusDetail = aggregate ? 'A planilha informa só o total de contatos' : 'Avaliação não informada';
  const tiles: { label: string; value: number | null; detail: string; icon: typeof Clock; iconColor: string }[] = [
    { label: 'Contatos identificados', value: data.total, detail: aggregate ? 'Total informado na coluna de contatos da planilha' : `${number(data.pessoas_distintas ?? 0)} pessoas distintas · ${number(data.casos_com_contatos ?? 0)} casos com contatos`, icon: Users, iconColor: 'text-teal-700' },
    { label: 'Investigados (avaliados)', value: noStatus ? null : data.avaliados, detail: noStatus ? noStatusDetail : `${share(data.avaliados ?? 0, data.total)} dos contatos do recorte`, icon: STATUS.avaliado.icon, iconColor: STATUS.avaliado.iconColor },
    { label: 'Pendentes de avaliação', value: noStatus ? null : data.pendentes, detail: noStatus ? noStatusDetail : `${share(data.pendentes ?? 0, data.total)} dos contatos do recorte`, icon: STATUS.pendente.icon, iconColor: STATUS.pendente.iconColor },
    { label: 'Sem informação ou outra situação', value: data.sem_informacao === null ? null : data.sem_informacao + (data.outra_situacao ?? 0), detail: data.sem_informacao === null ? noStatusDetail : `${number(data.sem_informacao)} sem informação · ${number(data.outra_situacao ?? 0)} outra situação. Não contam como avaliados nem pendentes.`, icon: STATUS.sem_informacao.icon, iconColor: STATUS.sem_informacao.iconColor },
  ];
  const notes = [
    data.filtros_nao_aplicados.length > 0 && `Os filtros de ${data.filtros_nao_aplicados.join(', ')} não se aplicam aos contatos: a aba de casos não tem id_caso para fazer o vínculo.`,
    data.caso_nao_encontrado > 0 && `${number(data.caso_nao_encontrado)} contatos citam um caso que não existe na aba de casos.`,
    aggregate && 'A planilha não tem a aba Contatos: estes são os totais informados na coluna de contatos, por UBS e por período. Não é possível saber quantas pessoas distintas são, nem quais já foram avaliadas.',
    !aggregate && !data.avaliacao_disponivel && 'A aba de contatos não informa a situação da avaliação.',
  ].filter((note): note is string => Boolean(note));
  // por_unidade já vem ordenado por total de contatos (desc.); só UBS identificadas entram no destaque
  const top = data.por_unidade.filter(unit => unit.unidade && unit.total > 0).slice(0, 3);
  const units = showAllUnits ? data.por_unidade : data.por_unidade.slice(0, 5);
  const visibleContacts = showAllContacts ? matches : matches.slice(0, 10);
  const followUp = Object.entries(data.acompanhamento).sort((a, b) => b[1] - a[1]);

  return <section className="panel overflow-hidden" aria-labelledby="contacts-title">
    <div className="p-5 sm:p-6">{header}</div>

    <div className="grid gap-4 px-5 sm:grid-cols-2 sm:px-6 lg:grid-cols-4">
      {tiles.map(tile => <div key={tile.label} className="rounded-xl border border-slate-200/80 p-4">
        <div className="flex items-center justify-between gap-2"><span className="text-xs font-medium uppercase tracking-wide text-slate-500">{tile.label}</span><tile.icon size={18} className={tile.iconColor} aria-hidden="true" /></div>
        <p className="mt-2 text-3xl font-semibold tracking-tight tabular-nums text-slate-800">{tile.value === null ? '—' : number(tile.value)}</p>
        <p className="mt-1 text-xs leading-relaxed text-slate-500">{tile.detail}</p>
      </div>)}
    </div>

    {top.length > 0 && <div className="mx-5 mt-4 flex flex-wrap items-center gap-2 rounded-xl border border-indigo-100 bg-indigo-50/60 px-4 py-3 text-xs text-slate-700 sm:mx-6">
      <span className="flex items-center gap-1.5 font-semibold text-indigo-900"><Trophy size={14} aria-hidden="true" />UBS com mais contatos:</span>
      {top.map((unit, index) => <button key={JSON.stringify([unit.unidade, unit.municipio, unit.estado])} disabled={unit.unidade === selectedUnit}
        className="rounded-full border border-indigo-200 bg-white px-3 py-1 font-medium text-slate-700 hover:border-indigo-400 disabled:cursor-default disabled:hover:border-indigo-200"
        onClick={() => onSelectUnit(unit.unidade ?? '', unit.municipio ?? '', unit.estado ?? '')}>
        {index + 1}º {unit.unidade} · <span className="tabular-nums">{number(unit.total)}</span> <span className="text-slate-500">({share(unit.total, data.total)})</span>
      </button>)}
    </div>}

    {notes.length > 0 && <ul className="mx-5 mt-4 space-y-1 rounded-xl bg-amber-50 px-4 py-3 text-xs leading-relaxed text-amber-900 sm:mx-6">{notes.map(note => <li key={note} className="flex gap-2"><AlertCircle size={14} className="mt-0.5 shrink-0" aria-hidden="true" />{note}</li>)}</ul>}

    {data.total === 0 ? <p role="status" className="px-6 py-6 text-sm text-slate-500">Nenhum contato registrado neste recorte.</p> : <>
      <div className="mt-6 border-t border-slate-100">
        <h3 className="px-5 pt-5 text-sm font-semibold text-slate-700 sm:px-6">Contatos por UBS</h3>
        <div className="overflow-x-auto">
          <table className="mt-3 w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs text-slate-500"><tr><th className="px-6 py-3">UBS responsável</th><th className="px-4 py-3 text-right">Contatos</th><th className="px-4 py-3 text-right">Avaliados</th><th className="px-4 py-3 text-right">Pendentes</th><th className="px-4 py-3 text-right">Sem inf. / outra</th><th className="px-6 py-3">Avaliados no total da UBS</th></tr></thead>
            <tbody className="divide-y divide-slate-100">{units.map(unit => <tr key={JSON.stringify([unit.unidade, unit.municipio, unit.estado])} className="hover:bg-teal-50/50">
              <td className="px-6 py-4">{unit.unidade && unit.unidade !== selectedUnit
                ? <button className="flex items-center gap-2 text-left font-semibold text-teal-800 hover:underline" onClick={() => onSelectUnit(unit.unidade ?? '', unit.municipio ?? '', unit.estado ?? '')}>{unit.unidade}<ArrowUpRight size={14} className="shrink-0" /></button>
                : <span className={unit.unidade ? 'font-semibold text-slate-800' : 'italic text-slate-500'}>{unit.unidade ?? 'UBS não informada'}</span>}
                <span className="mt-1 block text-xs text-slate-500">{[unit.municipio, unit.estado].filter(Boolean).join(' · ') || 'Localidade não informada'}</span></td>
              <td className="px-4 py-4 text-right font-semibold tabular-nums text-slate-800">{number(unit.total)}</td>
              <td className="px-4 py-4 text-right tabular-nums text-slate-600">{unknown(unit.total, unit.sem_informacao) ? '—' : number(unit.avaliados ?? 0)}</td>
              <td className="px-4 py-4 text-right tabular-nums text-slate-600">{unknown(unit.total, unit.sem_informacao) ? '—' : number(unit.pendentes ?? 0)}</td>
              <td className="px-4 py-4 text-right tabular-nums text-slate-600">{unit.sem_informacao === null ? '—' : number(unit.sem_informacao + (unit.outra_situacao ?? 0))}</td>
              <td className="min-w-[170px] px-6 py-4"><div className="flex items-center gap-3"><div className="h-1.5 w-20 rounded-full bg-slate-100"><div className="h-full rounded-full bg-teal-600" style={{ width: `${unit.total && unit.avaliados !== null ? unit.avaliados / unit.total * 100 : 0}%` }} /></div><span className="tabular-nums text-slate-600">{unknown(unit.total, unit.sem_informacao) ? '—' : share(unit.avaliados ?? 0, unit.total)}</span></div></td>
            </tr>)}</tbody>
          </table>
        </div>
        {data.por_unidade.length > 5 && <div className="border-t border-slate-100 px-6 py-3"><button className="button-secondary" aria-expanded={showAllUnits} onClick={() => setShowAllUnits(!showAllUnits)}>{showAllUnits ? 'Mostrar menos UBS' : `Ver todas as ${data.por_unidade.length} UBS`}</button></div>}
      </div>

      {!aggregate && <div className="border-t border-slate-100">
        <div className="flex flex-wrap items-end justify-between gap-3 px-5 pt-5 sm:px-6">
          <div><h3 className="text-sm font-semibold text-slate-700">Acompanhamento individual</h3><p className="mt-1 text-xs text-slate-500">Cada linha é um contato vinculado a um caso. Somente códigos anonimizados são exibidos.</p></div>
          <div className="flex flex-wrap gap-2">
            <label className="flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2"><Search size={15} className="shrink-0 text-slate-400" /><input aria-label="Buscar código do contato ou do caso" className="w-44 min-w-0 bg-transparent text-sm outline-none" placeholder="Código do contato ou caso" value={search} onChange={event => { setSearch(event.target.value); setShowAllContacts(false); }} /></label>
            <select aria-label="Filtrar pela situação da avaliação" value={status} onChange={event => { setStatus(event.target.value as '' | SituacaoAvaliacao); setShowAllContacts(false); }} className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700">
              <option value="">Todas as situações</option>
              {(Object.keys(STATUS) as SituacaoAvaliacao[]).map(key => <option key={key} value={key}>{STATUS[key].label}</option>)}
            </select>
          </div>
        </div>
        {followUp.length > 0 && <p className="px-5 pt-3 text-xs text-slate-500 sm:px-6">Situação do acompanhamento: {followUp.map(([label, count]) => `${label} (${number(count)})`).join(' · ')}</p>}
        <div className="overflow-x-auto">
          <table className="mt-3 w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs text-slate-500"><tr><th className="px-6 py-3">Contato</th><th className="px-4 py-3">Caso vinculado</th><th className="px-4 py-3">UBS responsável</th><th className="px-4 py-3">Avaliação</th><th className="px-6 py-3">Acompanhamento</th></tr></thead>
            <tbody className="divide-y divide-slate-100">{visibleContacts.map(row => <tr key={JSON.stringify([row.id_caso, row.id_contato])}>
              <td className="px-6 py-3 font-mono text-xs font-semibold text-slate-800">{row.id_contato}</td>
              <td className="px-4 py-3"><span className="font-mono text-xs text-slate-700">{row.id_caso}</span>{row.caso_encontrado === false && <span className="ml-2 rounded-full bg-amber-50 px-2 py-0.5 text-[11px] text-amber-900">caso não encontrado</span>}</td>
              <td className="px-4 py-3 text-slate-600">{row.unidade ?? <span className="italic text-slate-400">Não informada</span>}</td>
              <td className="px-4 py-3"><StatusBadge status={row.avaliacao} original={row.situacao_avaliacao} /></td>
              <td className="px-6 py-3 text-slate-600">{row.situacao_acompanhamento ?? <span className="text-slate-400">{data.acompanhamento_disponivel ? 'Não informado' : '—'}</span>}</td>
            </tr>)}</tbody>
          </table>
        </div>
        {!matches.length && <p role="status" className="px-6 py-5 text-sm text-slate-500">Nenhum contato encontrado. Ajuste a busca ou a situação.</p>}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 px-6 py-4 text-xs text-slate-500"><span>{visibleContacts.length} de {matches.length} contatos{matches.length !== data.total && ` (${number(data.total)} no recorte)`}</span>{matches.length > 10 && <button className="button-secondary" aria-expanded={showAllContacts} onClick={() => setShowAllContacts(!showAllContacts)}>{showAllContacts ? 'Mostrar menos' : 'Ver todos os contatos'}</button>}</div>
      </div>}
    </>}
  </section>;
}
