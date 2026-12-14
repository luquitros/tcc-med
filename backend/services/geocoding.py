import json
import os
import math
import re
from functools import lru_cache

import pandas as pd
from unidecode import unidecode

DATA_DIR = os.path.join(os.path.dirname(os.path.dirname(__file__)), "data")
MUNICIPIOS_FILE = os.path.join(DATA_DIR, "municipios.json")
# Coordenadas das unidades de saúde que a planilha não informa; preenchida pela equipe.
UNIDADES_FILE = os.path.join(DATA_DIR, "unidades.json")
municipios_db = []

try:
    with open(MUNICIPIOS_FILE, "r", encoding="utf-8") as f:
        municipios_db = json.load(f)
except FileNotFoundError:
    municipios_db = []


@lru_cache(maxsize=1)
def _load_unidades() -> tuple[dict, dict]:
    """Referência local de coordenadas por UBS: (por id_unidade, por nome).

    Lida uma vez por processo; editar o arquivo exige reiniciar o backend.
    """
    try:
        with open(UNIDADES_FILE, "r", encoding="utf-8") as reference:
            content = json.load(reference)
    except (FileNotFoundError, ValueError):
        return {}, {}
    entries = content.get("unidades", []) if isinstance(content, dict) else content
    by_id, by_name = {}, {}
    for entry in entries if isinstance(entries, list) else []:
        if not isinstance(entry, dict):
            continue
        pair = (entry.get("latitude"), entry.get("longitude"))
        if not valid_coordinates(*pair):
            continue  # entrada ainda sem coordenada: a UBS fica fora do mapa
        pair = (float(pair[0]), float(pair[1]))
        if entry.get("id_unidade"):
            by_id.setdefault(normalize_string(str(entry["id_unidade"])), pair)
        if entry.get("unidade"):
            by_name.setdefault(normalize_string(str(entry["unidade"])), pair)
    return by_id, by_name


def normalize_string(s: str) -> str:
    if not isinstance(s, str):
        return ""
    return re.sub(r"\s+", " ", unidecode(s).lower().strip())


def find_unidade(unidade, id_unidade=None) -> tuple | None:
    """Coordenadas da UBS na referência local, pelo id ou pelo nome."""
    by_id, by_name = _load_unidades()
    if id_unidade and not (isinstance(id_unidade, float) and math.isnan(id_unidade)):
        found = by_id.get(normalize_string(str(id_unidade)))
        if found:
            return found
    if unidade and not (isinstance(unidade, float) and math.isnan(unidade)):
        return by_name.get(normalize_string(str(unidade)))
    return None

def geocode_municipio(nome: str, uf: str) -> tuple:
    municipio = find_municipio(nome, uf)
    return (municipio['latitude'], municipio['longitude']) if municipio else None


def find_municipio(nome: str, uf: str = '') -> dict | None:
    nome_norm = normalize_string(nome)
    uf_norm = normalize_string(uf)
    if not nome_norm:
        return None
    matches = [municipio for municipio in municipios_db
               if normalize_string(municipio['nome']) == nome_norm
               and (not uf_norm or normalize_string(municipio['uf']) == uf_norm)]
    return matches[0] if len(matches) == 1 else None


def valid_coordinates(latitude, longitude) -> bool:
    try:
        latitude, longitude = float(latitude), float(longitude)
        return (math.isfinite(latitude) and math.isfinite(longitude)
                and -90 <= latitude <= 90 and -180 <= longitude <= 180
                and (latitude, longitude) != (0, 0))
    except (ValueError, TypeError):
        return False

def enrich_dataframe(df: pd.DataFrame) -> pd.DataFrame:
    lats = []
    lngs = []
    estados = []
    for _, row in df.iterrows():
        source_latitude = row.get('latitude')
        source_longitude = row.get('longitude')
        municipio = find_municipio(row.get('municipio', ''), row.get('estado', ''))
        if valid_coordinates(source_latitude, source_longitude):
            lats.append(float(source_latitude))
            lngs.append(float(source_longitude))
            estados.append(row.get('estado', '') or (municipio['uf'] if municipio else ''))
            continue

        municipio = find_municipio(row.get('municipio', ''), row.get('estado', ''))
        # Referência local de UBS antes da municipal: posiciona a unidade, não a cidade inteira.
        coords = find_unidade(row.get('unidade'), row.get('id_unidade'))
        coords = coords or geocode_municipio(row.get('municipio', ''), row.get('estado', ''))
        if coords:
            lats.append(coords[0])
            lngs.append(coords[1])
        else:
            lats.append(None)
            lngs.append(None)
        estados.append(row.get('estado', '') or (municipio['uf'] if municipio else ''))
    
    df['latitude'] = lats
    df['longitude'] = lngs
    df['estado'] = estados
    return df
