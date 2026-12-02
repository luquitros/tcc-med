"""Gera uma planilha de exemplo com todas as colunas que o painel reconhece.

Dados sintéticos, sem qualquer informação de pessoa real. As localidades e as
coordenadas são as mesmas da demonstração embutida na API (/exemplo) e da
referência local em data/municipios.json.

Uso:
    python gerar_planilha_exemplo.py [caminho/do/arquivo.xlsx]
"""
import random
import sys
from pathlib import Path

import pandas as pd

SAIDA_PADRAO = Path(__file__).resolve().parent.parent / 'exemplos' / 'planilha-exemplo-completa.xlsx'

# Coordenadas conforme backend/data/municipios.json
COORDENADAS = {
    'São Luís': (-2.52972, -44.3028),
    'Imperatriz': (-5.51833, -47.4775),
    'Açailândia': (-4.9515026, -47.500732),
    'Cidelândia': (-5.174655, -47.7833531),
    'João Lisboa': (-5.44363, -47.406388),
    'Davinópolis': (-5.5265775, -47.3942217),
}

# id_unidade, unidade, município, UF, bairros
UNIDADES = [
    ('101', 'UBS Centro', 'São Luís', 'MA', ['Centro', 'Madre Deus']),
    ('102', 'UBS Cohab', 'São Luís', 'MA', ['Cohab', 'Cidade Operária']),
    ('103', 'UBS Bacuri', 'Imperatriz', 'MA', ['Bacuri', 'Centro']),
    ('104', 'UBS Nova Imperatriz', 'Imperatriz', 'MA', ['Nova Imperatriz', 'Parque Alvorada']),
    ('105', 'UBS Vila Ildemar', 'Açailândia', 'MA', ['Vila Ildemar', 'Centro']),
    ('106', 'UBS Centro Cidelândia', 'Cidelândia', 'MA', ['Centro']),
    ('107', 'UBS São José', 'João Lisboa', 'MA', ['São José', 'Centro']),
    ('108', 'UBS Davinópolis', 'Davinópolis', 'MA', ['Centro']),
]

# rótulo, classificação operacional, coluna de contagem, peso
FORMAS = [
    ('Dimorfa', 'MB', 'dimorfa', 32),
    ('Virchowiana', 'MB', 'virchowiana', 20),
    ('Tuberculoide', 'PB', 'tuberculoide', 24),
    ('Indeterminada', 'PB', 'indeterminada', 13),
    ('Neural Pura', 'PB', 'neural_pura', 11),
]

# Frações dos casos marcadas com cada indicador (o limiar do painel é 10%)
PROPORCAO_MENORES_15 = 0.12
PROPORCAO_GRAU_2 = 0.13

FAIXAS_ADULTAS = ['15-29', '30-44', '45-59', '60+']
ACOMPANHAMENTO = ['Em acompanhamento', 'Em acompanhamento', 'Alta do acompanhamento', 'Não iniciado']
# Situações reconhecidas pelo painel; o vazio aparece como "sem informação"
AVALIACAO = ['Avaliado', 'Avaliado', 'Avaliado', 'Examinado', 'Pendente', 'Pendente', 'Agendado', None]


def gerar_casos(sorteio: random.Random) -> list[dict]:
    """Uma linha por caso: casos_novos = 1 e um id_caso para vincular os contatos."""
    casos = []
    for bimestre in range(1, 7):
        for id_unidade, unidade, municipio, uf, bairros in UNIDADES:
            for _ in range(sorteio.choice([1, 2, 2, 3, 3, 4])):
                rotulo, classificacao, coluna, _peso = sorteio.choices(
                    FORMAS, weights=[forma[3] for forma in FORMAS])[0]
                latitude, longitude = COORDENADAS[municipio]
                # Mês dentro do bimestre, para a série temporal acompanhar o período
                mes = bimestre * 2 - sorteio.choice([1, 0])
                caso = {
                    'id_caso': '',  # numerado depois, na ordem final
                    'id_unidade': id_unidade,
                    'unidade': unidade,
                    'municipio': municipio,
                    'estado': uf,
                    'bairro': sorteio.choice(bairros),
                    'latitude': latitude,
                    'longitude': longitude,
                    'bimestre': f'{bimestre}º bimestre 2025',
                    'bimestre_ordem': bimestre,
                    'data_notificacao': f'2025-{mes:02d}-{sorteio.choice([5, 12, 19, 26]):02d}',
                    'classificacao_operacional': classificacao,
                    'casos_novos': 1,
                    'pb': int(classificacao == 'PB'),
                    'mb': int(classificacao == 'MB'),
                    'total_pb_mb': 1,
                    'indeterminada': 0,
                    'tuberculoide': 0,
                    'dimorfa': 0,
                    'virchowiana': 0,
                    'neural_pura': 0,
                    'total_formas': 1,
                    'forma_predominante': rotulo,
                    'menores_de_15': 0,
                    'grau_incapacidade_2': 0,
                    'grau_incapacidade': sorteio.choice([0, 0, 1]),
                    'faixa_etaria': sorteio.choice(FAIXAS_ADULTAS),
                    'sexo': sorteio.choice(['M', 'M', 'F']),
                    'casos_acompanhamento': sorteio.choice([0, 0, 1, 2]),
                    'tem_casos': 'Sim',
                    'tem_menor_15': 'Não',
                    'tem_grau_2': 'Não',
                }
                caso[coluna] = 1
                casos.append(caso)

    # Proporções fixas, acima dos limiares exploratórios do painel (10%),
    # para a demonstração mostrar os dois quadros de atenção.
    marcar(casos, sorteio, PROPORCAO_MENORES_15, 'menores_de_15', 'tem_menor_15',
           extras={'faixa_etaria': '0-14'})
    marcar(casos, sorteio, PROPORCAO_GRAU_2, 'grau_incapacidade_2', 'tem_grau_2',
           extras={'grau_incapacidade': 2})

    casos.sort(key=lambda linha: (linha['data_notificacao'], linha['id_unidade']))
    for numero, caso in enumerate(casos, start=1):
        caso['id_caso'] = f'CASO-{numero:03d}'
    return casos


def marcar(casos: list[dict], sorteio: random.Random, proporcao: float,
           contagem: str, bandeira: str, extras: dict) -> None:
    """Marca uma fração exata dos casos com um indicador (menores de 15, grau 2)."""
    for caso in sorteio.sample(casos, round(len(casos) * proporcao)):
        caso[contagem] = 1
        caso[bandeira] = 'Sim'
        caso.update(extras)


def gerar_contatos(casos: list[dict], sorteio: random.Random) -> list[dict]:
    """Contatos domiciliares. A unidade de contagem é o vínculo contato-caso."""
    contatos = []
    numero = 0
    for caso in casos:
        for _ in range(sorteio.choice([0, 1, 2, 2, 3, 3, 4, 5])):
            numero += 1
            contatos.append({
                'id_contato': f'CT-{numero:04d}',
                'id_caso': caso['id_caso'],
                'id_unidade': caso['id_unidade'],
                'unidade': caso['unidade'],
                'municipio': caso['municipio'],
                'estado': caso['estado'],
                'situacao_avaliacao': sorteio.choice(AVALIACAO),
                'situacao_acompanhamento': sorteio.choice(ACOMPANHAMENTO),
            })

    # Duas pessoas que convivem com mais de um caso da mesma UBS: o painel conta
    # os dois vínculos e mostra à parte o número de pessoas distintas.
    for contato in contatos[:2]:
        outro = next((caso for caso in casos
                      if caso['id_unidade'] == contato['id_unidade']
                      and caso['id_caso'] != contato['id_caso']), None)
        if outro:
            contatos.append({**contato, 'id_caso': outro['id_caso'],
                             'situacao_avaliacao': sorteio.choice(AVALIACAO),
                             'situacao_acompanhamento': sorteio.choice(ACOMPANHAMENTO)})
    return contatos


def main() -> None:
    sorteio = random.Random(7)
    casos = gerar_casos(sorteio)
    contatos = gerar_contatos(casos, sorteio)

    destino = Path(sys.argv[1]) if len(sys.argv) > 1 else SAIDA_PADRAO
    destino.parent.mkdir(parents=True, exist_ok=True)
    with pd.ExcelWriter(destino, engine='openpyxl') as arquivo:
        pd.DataFrame(casos).to_excel(arquivo, sheet_name='Dados', index=False)
        pd.DataFrame(contatos).to_excel(arquivo, sheet_name='Contatos', index=False)

    print(f'{destino} · {len(casos)} casos · {len(contatos)} vínculos de contato')


if __name__ == '__main__':
    main()
