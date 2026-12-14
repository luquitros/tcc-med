"""Contatos domiciliares: importação da aba de contatos, vínculo com os casos e indicadores.

Contatos ficam em uma tabela própria. Eles nunca entram nos indicadores de casos.
A unidade de contagem é o vínculo contato-caso: a mesma pessoa pode ser contato de dois casos.
"""
import io
import re

import pandas as pd
from unidecode import unidecode

from services.excel_parser import COLUMN_MAPPING, CONTACT_ID_VARIANTS, find_column, normalize_col_name, normalize_id

CONTACT_COLUMNS = {
    'id_contato': CONTACT_ID_VARIANTS,
    'id_caso': COLUMN_MAPPING['id_caso'],
    'id_unidade': COLUMN_MAPPING['id_unidade'],
    'unidade': COLUMN_MAPPING['unidade'],
    'municipio': COLUMN_MAPPING['municipio'],
    'estado': COLUMN_MAPPING['estado'],
    'situacao_avaliacao': ['situacao_avaliacao', 'status_avaliacao', 'avaliacao', 'avaliado', 'examinado', 'situacao_exame'],
    'situacao_acompanhamento': ['situacao_acompanhamento', 'status_acompanhamento', 'acompanhamento'],
}
LOCATION_FIELDS = ['id_unidade', 'unidade', 'municipio', 'estado']

EVALUATED = {'avaliado', 'avaliada', 'examinado', 'examinada', 'sim', 's', 'realizado', 'realizada',
             'concluido', 'concluida', 'avaliacao realizada', 'exame realizado', '1', 'true'}
PENDING = {'pendente', 'nao avaliado', 'nao avaliada', 'nao examinado', 'nao examinada', 'nao', 'n',
           'aguardando', 'aguardando avaliacao', 'a avaliar', 'agendado', 'agendada', 'avaliacao agendada',
           'nao realizado', 'nao realizada', 'avaliacao pendente', '0', 'false'}

# Colunas que podem identificar pessoas. São ignoradas na importação.
PERSONAL_COLUMN = re.compile(r'(^|_)(nome|cpf|cns|rg|telefone|celular|fone|endereco|logradouro|email|e-mail|nascimento|mae|pai|cartao_sus)(_|$)')

# Filtros que descrevem o caso (e não a UBS ou a localidade do contato).
CASE_FILTERS = ['bairro', 'bimestre', 'forma_predominante', 'tem_menor_15', 'tem_grau_2',
                'data_inicio', 'data_fim', 'classificacao']
FILTER_LABELS = {'bairro': 'bairro', 'bimestre': 'bimestre', 'forma_predominante': 'forma clínica',
                 'tem_menor_15': 'menores de 15', 'tem_grau_2': 'grau 2', 'data_inicio': 'data inicial',
                 'data_fim': 'data final', 'classificacao': 'classificação'}


def _text(value):
    if value is None or (not isinstance(value, str) and pd.isna(value)):
        return None
    if isinstance(value, float) and value.is_integer():
        value = int(value)
    text = re.sub(r'\s+', ' ', str(value)).strip()
    return text or None


def _status_key(value):
    return re.sub(r'[\s_-]+', ' ', unidecode(value).lower()).strip()


def classify_evaluation(value):
    if value is None:
        return 'sem_informacao'
    key = _status_key(value)
    if key in EVALUATED:
        return 'avaliado'
    if key in PENDING:
        return 'pendente'
    return 'outra'


def _valid_cpf(digits: str) -> bool:
    if len(digits) != 11 or len(set(digits)) == 1:
        return False
    for size in (9, 10):
        total = sum(int(digit) * (size + 1 - index) for index, digit in enumerate(digits[:size]))
        if (total * 10 % 11) % 10 != int(digits[size]):
            return False
    return True


def looks_like_document(identifier) -> bool:
    """CPF válido ou número de 15 dígitos (formato do CNS)."""
    if not identifier:
        return False
    text = str(identifier).strip()
    if not re.fullmatch(r'[\d.\-\s/]+', text):
        return False
    digits = re.sub(r'\D', '', text)
    return _valid_cpf(digits) or len(digits) == 15


def case_id_warnings(cases: pd.DataFrame) -> list[str]:
    if 'id_caso' not in cases.columns or cases['id_caso'].isna().all():
        return []
    if cases['id_caso'].dropna().map(looks_like_document).any():
        raise ValueError('A coluna id_caso contém valores com formato de CPF ou CNS. Use um código anonimizado.')
    warnings = []
    repeated = cases['id_caso'].dropna().duplicated(keep=False)
    if repeated.any():
        warnings.append(f'{int(cases["id_caso"].dropna()[repeated].nunique())} identificadores de caso aparecem em mais de uma linha da aba de casos. '
                        'As contagens de casos foram mantidas como informadas; confira se não há duplicidade.')
    not_single = cases['id_caso'].notna() & (cases['casos_novos'] != 1)
    if not_single.any():
        warnings.append(f'{int(not_single.sum())} linhas com id_caso não têm casos_novos igual a 1. '
                        'Cada linha identificada deve representar um caso.')
    missing = int(cases['id_caso'].isna().sum())
    if missing:
        warnings.append(f'{missing} linhas da aba de casos não têm id_caso; seus contatos não podem ser vinculados.')
    return warnings


def parse_contacts(contents: bytes, cases: pd.DataFrame) -> tuple[pd.DataFrame | None, dict, list[str]]:
    """Lê a aba de contatos, se existir. Retorna (contatos, metadados, observações)."""
    with pd.ExcelFile(io.BytesIO(contents)) as workbook:
        sheets = [name for name in workbook.sheet_names
                  if find_column(workbook.parse(name, nrows=0), CONTACT_ID_VARIANTS) is not None]
        if not sheets:
            return None, {'disponivel': False}, []
        sheet = sheets[0]
        raw = workbook.parse(sheet, dtype=object).dropna(how='all')

    warnings = []
    if len(sheets) > 1:
        warnings.append(f'Mais de uma aba de contatos encontrada; apenas "{sheet}" foi importada.')
    raw.columns = [normalize_col_name(column) for column in raw.columns]

    columns = {field: find_column(raw, variants) for field, variants in CONTACT_COLUMNS.items()}
    if columns['id_caso'] is None:
        raise ValueError(f'A aba de contatos "{sheet}" precisa da coluna id_caso para vincular cada contato ao caso.')

    personal = [column for column in raw.columns
                if column not in columns.values() and PERSONAL_COLUMN.search(column)]
    if personal:
        warnings.append(f'Colunas com possíveis dados pessoais foram ignoradas na aba de contatos: {", ".join(personal)}. '
                        'Remova-as da planilha.')

    contacts = pd.DataFrame(index=raw.index)
    for field, source in columns.items():
        if source is None:
            contacts[field] = None
        elif field in ('id_contato', 'id_caso', 'id_unidade'):
            contacts[field] = raw[source].map(normalize_id)
        elif field in ('unidade', 'municipio', 'estado'):
            # Mesma normalização da aba de casos (apenas bordas), para o vínculo por nome coincidir
            contacts[field] = raw[source].map(lambda value: (str(value).strip() or None) if pd.notna(value) else None)
        else:
            contacts[field] = raw[source].map(_text)
    contacts['estado'] = contacts['estado'].map(lambda value: value.upper() if value else value)
    contacts = contacts.astype(object).where(contacts.notna(), None)

    if pd.concat([contacts['id_contato'], contacts['id_caso']]).map(looks_like_document).any():
        raise ValueError('A aba de contatos contém identificadores com formato de CPF ou CNS. Use códigos anonimizados.')

    incomplete = contacts['id_contato'].isna() | contacts['id_caso'].isna()
    if incomplete.any():
        warnings.append(f'{int(incomplete.sum())} linhas da aba de contatos foram descartadas por não informarem id_contato e id_caso.')
        contacts = contacts[~incomplete]

    # Duplicidade: o mesmo contato registrado mais de uma vez para o mesmo caso.
    pair = ['id_caso', 'id_contato']
    repeated = contacts.duplicated(subset=pair, keep='first')
    if repeated.any():
        distinct = contacts.fillna('').drop_duplicates()
        conflicts = len(distinct[distinct.duplicated(subset=pair, keep=False)][pair].drop_duplicates())
        message = f'{int(repeated.sum())} registros repetidos de contato para o mesmo caso foram removidos.'
        if conflicts:
            message += (f' {conflicts} desses contatos tinham informações divergentes entre as linhas; '
                        'foi mantida a primeira linha de cada um. Confira a planilha.')
        warnings.append(message)
        contacts = contacts[~repeated]

    # Vínculo com a aba de casos
    case_ids = cases['id_caso'].dropna() if 'id_caso' in cases.columns else pd.Series(dtype=object)
    linkable = not case_ids.empty
    if linkable:
        contacts['caso_encontrado'] = contacts['id_caso'].isin(set(case_ids))
        orphans = int((~contacts['caso_encontrado']).sum())
        if orphans:
            warnings.append(f'{orphans} contatos citam um id_caso que não existe na aba de casos. '
                            'Eles aparecem como "caso não encontrado" e ficam fora dos recortes por forma clínica, período ou bairro.')
        inherited = 0

        def single_value(series):
            known = series[series.notna() & (series.astype(str) != '')]
            return known.iloc[0] if known.nunique() == 1 else None

        for field in LOCATION_FIELDS:
            values = cases.dropna(subset=['id_caso']).groupby('id_caso')[field].agg(single_value)
            missing = contacts[field].isna() & contacts['id_caso'].isin(values.dropna().index)
            if missing.any():
                contacts.loc[missing, field] = contacts.loc[missing, 'id_caso'].map(values)
                if field == 'unidade':
                    inherited = int(missing.sum())
        if inherited:
            warnings.append(f'{inherited} contatos sem UBS informada receberam a UBS do caso vinculado.')
    else:
        contacts['caso_encontrado'] = None
        warnings.append('A aba de casos não possui id_caso. Os vínculos dos contatos não puderam ser conferidos e '
                        'os filtros de forma clínica, período e bairro não se aplicam aos contatos.')

    # Sem município/UF, o contato sumiria do recorte "Analisar UBS". Completa pela UBS informada na
    # aba de casos, somente quando aquele nome de unidade aponta para um único valor.
    completed = pd.Series(False, index=contacts.index)
    if 'unidade' in cases.columns:
        unit_cases = cases[cases['unidade'].notna()]
        for field in ['municipio', 'estado']:
            values = unit_cases.groupby('unidade')[field].agg(
                lambda series: series.fillna('').iloc[0] if series.fillna('').nunique() == 1 else None)
            known = values[values.notna() & (values != '')]
            missing = contacts[field].isna() & contacts['unidade'].isin(known.index)
            if field == 'estado':
                # Não atribui a UF de outra localidade a um contato que informou município diferente
                cities = unit_cases.groupby('unidade')['municipio'].first()
                missing &= contacts['municipio'].isna() | (contacts['municipio'] == contacts['unidade'].map(cities))
            contacts.loc[missing, field] = contacts.loc[missing, 'unidade'].map(known)
            completed |= missing
    if completed.any():
        warnings.append(f'{int(completed.sum())} contatos receberam município ou UF a partir da UBS informada na aba de casos.')

    contacts['avaliacao'] = contacts['situacao_avaliacao'].map(classify_evaluation)
    if columns['situacao_avaliacao'] is None:
        warnings.append('A aba de contatos não possui situacao_avaliacao; a avaliação aparece como "sem informação".')
    unknown = sorted(contacts.loc[contacts['avaliacao'] == 'outra', 'situacao_avaliacao'].unique())
    if unknown:
        warnings.append(f'Situações de avaliação não reconhecidas como avaliado ou pendente: {", ".join(unknown[:6])}'
                        f'{"…" if len(unknown) > 6 else ""}. Elas aparecem como "outra situação".')
    shared = contacts.groupby('id_contato')['id_caso'].nunique()
    if (shared > 1).any():
        warnings.append(f'{int((shared > 1).sum())} contatos estão vinculados a mais de um caso. '
                        'Cada vínculo é contado separadamente; o painel também mostra o número de pessoas distintas.')
    if not contacts['unidade'].notna().all():
        warnings.append(f'{int(contacts["unidade"].isna().sum())} contatos sem UBS informada não aparecem no recorte por unidade.')

    warnings.insert(0, f'Aba de contatos importada: {sheet}. {len(contacts)} vínculos contato-caso. '
                       'Contatos não entram nos indicadores de casos.')
    metadata = {
        'disponivel': True,
        'aba': sheet,
        'vinculo_verificavel': linkable,
        'acompanhamento_disponivel': columns['situacao_acompanhamento'] is not None,
        'avaliacao_disponivel': columns['situacao_avaliacao'] is not None,
    }
    return contacts.reset_index(drop=True), metadata, warnings


def filter_contacts(contacts: pd.DataFrame, filters: dict, filtered_case_ids) -> tuple[pd.DataFrame, list[str]]:
    """Aplica o recorte aos contatos.

    UBS e localidade usam os campos do próprio contato. Os filtros que descrevem o caso
    (forma clínica, período...) usam o caso vinculado: `filtered_case_ids` é o conjunto de
    id_caso que passam nesses filtros, ou None quando a base não permite o vínculo.
    """
    for field in ['estado', 'municipio', 'unidade', 'id_unidade']:
        if filters.get(field):
            contacts = contacts[contacts[field].astype(str) == str(filters[field])]
    active = [name for name in CASE_FILTERS if filters.get(name)]
    if not active:
        return contacts, []
    if filtered_case_ids is None:
        return contacts, [FILTER_LABELS[name] for name in active]
    return contacts[contacts['id_caso'].isin(filtered_case_ids)], []


def period_comparison(cases_in_scope: pd.DataFrame, all_cases: pd.DataFrame,
                      contacts: pd.DataFrame, linkable: bool) -> tuple[list[dict] | None, int]:
    """Casos novos e contatos do recorte, mês a mês, para comparação lado a lado.

    O contato não tem data própria: entra no mês de notificação do caso vinculado.
    Retorna (série, contatos sem período). A série é None quando a base não permite o vínculo.
    """
    if not linkable:
        return None, len(contacts)
    case_months = pd.Series(dtype='int64')
    if not cases_in_scope.empty:
        case_months = cases_in_scope.groupby(cases_in_scope['data_notificacao'].dt.to_period('M'))['casos_novos'].sum()
    case_dates = all_cases.dropna(subset=['id_caso']).groupby('id_caso')['data_notificacao'].min()
    months = pd.to_datetime(contacts['id_caso'].map(case_dates)).dt.to_period('M')
    dated = contacts.assign(mes=months)[months.notna()]
    contact_months = dated.groupby('mes').size()
    evaluated_months = dated[dated['avaliacao'] == 'avaliado'].groupby('mes').size()
    pending_months = dated[dated['avaliacao'] == 'pendente'].groupby('mes').size()

    from services.analytics import period_label
    periods = sorted(set(case_months.index) | set(contact_months.index))
    series = [{
        'periodo': period_label(period),
        'casos_novos': int(case_months.get(period, 0)),
        'contatos': int(contact_months.get(period, 0)),
        'avaliados': int(evaluated_months.get(period, 0)),
        'pendentes': int(pending_months.get(period, 0)),
    } for period in periods]
    return series, int(months.isna().sum())


def contact_summary(contacts: pd.DataFrame | None, metadata: dict, not_applied: list[str],
                    cases_in_scope: pd.DataFrame | None = None, all_cases: pd.DataFrame | None = None) -> dict:
    if contacts is None or not metadata.get('disponivel'):
        return {'disponivel': False}
    series, undated = None, len(contacts)
    if cases_in_scope is not None and all_cases is not None:
        series, undated = period_comparison(cases_in_scope, all_cases, contacts,
                                            metadata.get('vinculo_verificavel', False))
    counts = contacts['avaliacao'].value_counts()
    units = []
    if not contacts.empty:
        keys = ['unidade', 'municipio', 'estado']
        grouped = contacts.fillna({key: '' for key in keys}).groupby(keys)
        for (unit, city, state), group in grouped:
            unit_counts = group['avaliacao'].value_counts()
            units.append({
                'unidade': unit or None, 'municipio': city or None, 'estado': state or None,
                'total': len(group), 'avaliados': int(unit_counts.get('avaliado', 0)),
                'pendentes': int(unit_counts.get('pendente', 0)), 'outra_situacao': int(unit_counts.get('outra', 0)),
                'sem_informacao': int(unit_counts.get('sem_informacao', 0)),
            })
        units.sort(key=lambda item: (item['unidade'] is None, -item['total'], item['unidade'] or ''))
    follow_up = {}
    if metadata.get('acompanhamento_disponivel'):
        follow_up = contacts['situacao_acompanhamento'].fillna('Não informado').value_counts().astype(int).to_dict()
    records = contacts.sort_values(['id_caso', 'id_contato'])[
        ['id_contato', 'id_caso', 'id_unidade', 'unidade', 'municipio', 'estado', 'avaliacao',
         'situacao_avaliacao', 'situacao_acompanhamento', 'caso_encontrado']]
    return {
        'disponivel': True,
        'modo': 'detalhado',
        'vinculo_verificavel': metadata.get('vinculo_verificavel', False),
        'avaliacao_disponivel': metadata.get('avaliacao_disponivel', False),
        'acompanhamento_disponivel': metadata.get('acompanhamento_disponivel', False),
        'total': len(contacts),
        'pessoas_distintas': int(contacts['id_contato'].nunique()),
        'casos_com_contatos': int(contacts['id_caso'].nunique()),
        'avaliados': int(counts.get('avaliado', 0)),
        'pendentes': int(counts.get('pendente', 0)),
        'outra_situacao': int(counts.get('outra', 0)),
        'sem_informacao': int(counts.get('sem_informacao', 0)),
        'caso_nao_encontrado': int((contacts['caso_encontrado'] == False).sum()),  # noqa: E712
        'por_unidade': units,
        'acompanhamento': follow_up,
        'filtros_nao_aplicados': not_applied,
        'comparativo_periodo': series,
        'contatos_sem_periodo': undated,
        'contatos': records.astype(object).where(records.notna(), None).to_dict(orient='records'),
    }


def aggregate_contacts_available(cases: pd.DataFrame) -> bool:
    """A base traz a contagem de contatos na própria linha do caso?"""
    column = 'contatos_identificados'
    return column in cases.columns and bool(pd.to_numeric(cases[column], errors='coerce').notna().any())


def aggregate_contact_summary(cases_in_scope: pd.DataFrame, all_cases: pd.DataFrame) -> dict:
    """Resumo dos contatos para planilhas sem a aba de contatos, só com a contagem por linha.

    Sem a aba não existem pessoas nem situação de avaliação: só totais por UBS e por período.
    Como a contagem está na linha do caso, ela acompanha todos os filtros dos casos.
    """
    if not aggregate_contacts_available(all_cases):
        return {'disponivel': False}

    frame = cases_in_scope.assign(
        _contatos=pd.to_numeric(cases_in_scope.get('contatos_identificados'), errors='coerce').fillna(0))
    keys = ['unidade', 'municipio', 'estado']
    units = []
    if not frame.empty:
        for (unit, city, state), group in frame.fillna({key: '' for key in keys}).groupby(keys):
            total = int(group['_contatos'].sum())
            if not total:
                continue  # UBS sem contatos informados não entra na lista
            units.append({
                'unidade': unit or None, 'municipio': city or None, 'estado': state or None,
                'total': total, 'avaliados': None, 'pendentes': None,
                'outra_situacao': None, 'sem_informacao': None,
            })
        units.sort(key=lambda item: (item['unidade'] is None, -item['total'], item['unidade'] or ''))

    from services.analytics import period_label
    series, undated = [], 0
    if not frame.empty:
        dated = frame[frame['data_notificacao'].notna()]
        undated = int(frame.loc[frame['data_notificacao'].isna(), '_contatos'].sum())
        by_month = dated.groupby(dated['data_notificacao'].dt.to_period('M')).agg(
            casos=('casos_novos', 'sum'), contatos=('_contatos', 'sum'))
        series = [{'periodo': period_label(period), 'casos_novos': int(row.casos),
                   'contatos': int(row.contatos), 'avaliados': None, 'pendentes': None}
                  for period, row in by_month.iterrows()]

    return {
        'disponivel': True,
        'modo': 'agregado',
        'vinculo_verificavel': True,  # a contagem está na linha do caso: todos os filtros se aplicam
        'avaliacao_disponivel': False,
        'acompanhamento_disponivel': False,
        'total': int(frame['_contatos'].sum()) if not frame.empty else 0,
        'pessoas_distintas': None,
        'casos_com_contatos': None,
        'avaliados': None,
        'pendentes': None,
        'outra_situacao': None,
        'sem_informacao': None,
        'caso_nao_encontrado': 0,
        'por_unidade': units,
        'acompanhamento': {},
        'filtros_nao_aplicados': [],
        'comparativo_periodo': series,
        'contatos_sem_periodo': undated,
        'contatos': [],
    }
