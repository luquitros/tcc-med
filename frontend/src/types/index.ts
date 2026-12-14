export interface CasoHanseniase {
  municipio: string;
  estado: string;
  data_notificacao: string;
  bimestre?: string;
  bairro?: string;
  faixa_etaria?: string;
  sexo?: string;
  classificacao_operacional: string;
  casos_novos: number;
  pb?: number;
  mb?: number;
  total_pb_mb?: number;
  tuberculose?: number;
  dimorfa?: number;
  virchowiana?: number;
  indeterminada?: number;
  neural_pura?: number;
  contatos_identificados?: number;
  total_formas?: number;
  menores_de_15?: number;
  grau_incapacidade_2?: number;
  casos_acompanhamento?: number;
  grau_incapacidade?: number;
  latitude?: number;
  longitude?: number;
  id_unidade?: string;
  unidade?: string;
  bimestre_ordem?: number;
  forma_predominante?: string;
  tem_casos?: boolean;
  tem_menor_15?: boolean;
  tem_grau_2?: boolean;
  id_caso?: string | null;
}

export type SituacaoAvaliacao = 'avaliado' | 'pendente' | 'outra' | 'sem_informacao';

export interface ContatoDomiciliar {
  id_contato: string;
  id_caso: string;
  id_unidade: string | null;
  unidade: string | null;
  municipio: string | null;
  estado: string | null;
  avaliacao: SituacaoAvaliacao;
  situacao_avaliacao: string | null;
  situacao_acompanhamento: string | null;
  caso_encontrado: boolean | null;
}

/** null nos campos de situação = planilha sem a aba de contatos (modo agregado) */
export interface ContatosPorUnidade {
  unidade: string | null;
  municipio: string | null;
  estado: string | null;
  total: number;
  avaliados: number | null;
  pendentes: number | null;
  outra_situacao: number | null;
  sem_informacao: number | null;
}

export interface ComparativoPeriodo {
  periodo: string;
  casos_novos: number;
  contatos: number;
  avaliados: number | null;
  pendentes: number | null;
}

export type ContatosResumo =
  | { disponivel: false }
  | {
    disponivel: true;
    /** detalhado = aba Contatos (uma linha por pessoa); agregado = só a contagem na linha do caso */
    modo: 'detalhado' | 'agregado';
    vinculo_verificavel: boolean;
    avaliacao_disponivel: boolean;
    acompanhamento_disponivel: boolean;
    total: number;
    pessoas_distintas: number | null;
    casos_com_contatos: number | null;
    avaliados: number | null;
    pendentes: number | null;
    outra_situacao: number | null;
    sem_informacao: number | null;
    caso_nao_encontrado: number;
    por_unidade: ContatosPorUnidade[];
    acompanhamento: Record<string, number>;
    filtros_nao_aplicados: string[];
    /** Casos novos e contatos do recorte por mês de notificação do caso; null sem vínculo verificável */
    comparativo_periodo: ComparativoPeriodo[] | null;
    contatos_sem_periodo: number;
    contatos: ContatoDomiciliar[];
  };

export interface UploadResponse {
  success: boolean;
  message: string;
  total_registros: number;
  registros_validos: number;
  colunas_encontradas: string[];
  preview: Record<string, unknown>[];
  warnings?: string[];
  contatos_importados?: number | null;
}

export interface ResumoAnalytics {
  total_casos: number;
  casos_novos: number;
  municipios_afetados: number;
  variacao_percentual: number | null;
  evolucao_mensal: { periodo: string; casos: number }[];
  distribuicao_classificacao: Record<string, number>;
  distribuicao_faixa_etaria: Record<string, number>;
  top_estados: { estado: string; casos: number }[];
  top_municipios: { municipio: string; casos: number }[];
}

export interface MapaPoint {
  municipio: string;
  estado: string;
  latitude: number;
  longitude: number;
  total_casos: number;
  casos_novos: number;
}

export interface AlertaEpidemiologico {
  tipo: string;
  severidade: 'atencao' | 'alerta' | 'critico';
  titulo: string;
  mensagem: string;
  valor_calculado: number;
  limiar: number;
}

export interface UnidadeOption {
  id_unidade?: string;
  unidade: string;
}

export interface Filters {
  estado: string;
  municipio: string;
  bairro: string;
  unidade: string;
  bimestre: string;
  forma_predominante: string;
  tem_menor_15: string;
  tem_grau_2: string;
  classificacao: string;
  data_inicio: string;
  data_fim: string;
}
