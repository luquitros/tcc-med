// Formatação compartilhada pelos indicadores de UBS e de contatos

export const number = (value: number) => value.toLocaleString('pt-BR');

/** Percentual de `part` em `total`; "—" quando não há denominador. */
export const share = (part: number, total: number) => total ? `${(part / total * 100).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%` : '—';

/** Chave de UBS: nome + localidade + UF, a mesma usada no agrupamento dos casos e dos contatos. */
export const unitKey = (unit: string, city?: string | null, state?: string | null) => JSON.stringify([unit, city ?? '', state ?? '']);
