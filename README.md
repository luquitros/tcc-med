# Vigia Saúde

Painel desenvolvido como Trabalho de Conclusão de Curso (TCC). Transforma planilhas de notificações de hanseníase em mapas, gráficos e indicadores exploratórios, para apoiar a leitura territorial pelas equipes de vigilância.

## Executar

Requisitos: Python 3.10+ e Node.js compatível com as dependências do projeto (validado neste ambiente com Python 3.12 e Node.js 24).

Em um terminal:

```powershell
cd backend
python -m pip install -r requirements.txt
python -m uvicorn main:app --reload --host 127.0.0.1 --port 8000
```

Em outro terminal:

```powershell
cd frontend
npm ci
npm run dev -- --host 127.0.0.1
```

Abra http://localhost:5173. A documentação da API fica em http://localhost:8000/docs.

No Windows, use `npm.cmd` se a política do PowerShell bloquear `npm.ps1`. Se `python` apontar para o atalho da Microsoft Store, use o caminho da instalação real ou `py -3.12`.

## Demonstração em três minutos

1. **Problema (30 s):** planilhas dispersas dificultam a leitura territorial e a preparação de uma análise pela equipe.
2. **Entrada (30 s):** clique em **Explorar demonstração**. A API gera uma planilha sintética com 72 registros, seis localidades do Maranhão e seis meses de 2025. Ela passa pelo mesmo processamento de um upload.
3. **Território (60 s):** abra o painel, consulte um ponto, desligue a camada de calor e filtre um município. Mostre a cobertura geográfica e a atualização dos gráficos.
4. **Interpretação (30 s):** abra os sinais exploratórios, explique seus limiares de demonstração e consulte as observações de qualidade da importação.
5. **Próximos passos (30 s):** validar a utilidade com profissionais de vigilância, ampliar a referência geográfica e implementar persistência, controle de acesso e indicadores com denominadores adequados.

Os dados de demonstração são identificados no painel. Uma importação bem-sucedida substitui a base em memória para todos os clientes; uma importação inválida preserva a base anterior.

## Planilhas

### Dashboard municipal para apresentação

O painel inclui uma fila de análise de UBS, ordenada por casos novos ou pela presença de dois tipos de sinais registrados (menores de 15 anos e grau 2). A ordenação é exploratória e explícita; não estima risco nem recomenda automaticamente alocação de recursos. O botão **Analisar UBS** aplica unidade, localidade e UF aos indicadores e ao mapa. Unidades são agrupadas por nome + localidade + UF; a base precisa informar a coluna `unidade` para habilitar essa comparação.

A leitura territorial mostra a concentração nas três localidades com maior volume, a cobertura dos casos no mapa e uma tabela pesquisável, com seleção por clique e exportação CSV do recorte e da busca. Localidades sem coordenadas continuam na tabela. O gráfico temporal alterna entre valores por período e acumulados no recorte. O **Modo apresentação** oculta a navegação e recolhe os filtros, mantendo o recorte visível e permitindo reabrir os controles.

Roteiro para a banca: apresentar a base → comparar UBS e explicar o critério → analisar uma unidade → explorar o mapa e os períodos → limpar o recorte → mostrar lacunas de localização. Para justificar decisões de recursos, a gestão ainda precisa considerar capacidade das equipes, população atendida e validação dos registros.

Esta parte do painel foi verificada com TypeScript, build de produção e renderização estática, nos cenários de agregação, localidades homônimas em UFs distintas, cobertura parcial, base vazia e unidades ausentes. A interação e o layout em navegador continuam pendentes de validação manual.

Aceita `.xlsx` e `.xls`, até 10 MB. Arquivos XLS dependem de `xlrd`, incluído em `requirements.txt`. Use dados agregados sem identificadores pessoais.

O arquivo `exemplos/planilha-exemplo-completa.xlsx` traz dados sintéticos com todas as colunas descritas abaixo, incluindo a aba de contatos. Ele é gerado por `backend/gerar_planilha_exemplo.py` e serve de modelo para montar a planilha.

Em arquivos com várias abas, a importação identifica as abas com município ou unidade e contagens de casos. **Vence a aba com mais contagens preenchidas**; latitude e longitude apenas desempatam. O nome da aba escolhida aparece nas observações da importação. As outras abas não são somadas, evitando duplicação entre dados originais, dados preparados e indicadores. Na planilha usada neste trabalho, isso seleciona **Dados Originais**, que traz os números e as colunas de Neural e de contatos, enquanto **Dados Leaflet** está vazia. Quando só existe unidade, ela é usada como localidade.

As coordenadas não precisam estar na mesma aba dos números: a importação procura latitude e longitude em qualquer aba do arquivo e liga à UBS pelo `ID_Unidade` ou pelo nome da unidade (sem distinguir acentos, maiúsculas ou espaços repetidos).

| Campo | Uso |
|---|---|
| `municipio` | Localidade; aceita aliases com acentos e espaços. Se ausente, `unidade` serve como agrupador, mas não implica uma localização municipal. |
| `estado` | UF. Pode ser inferida somente quando o nome corresponde a uma única entrada da referência local. |
| `data_notificacao` | Preferencialmente data ISO, como `2025-03-15`. |
| `bimestre` | Alternativa à data; prefira informar o ano, como `2º bimestre 2025`. |
| `casos_novos` | Contagem inteira não negativa; pode ser derivada de PB + MB quando ausente. |
| `classificacao_operacional` | PB ou MB no formato detalhado. Ausência não é tratada como PB. |
| `pb`, `mb` | Contagens do formato agregado. |
| `latitude`, `longitude` | Coordenadas de referência opcionais; aceitam decimal com vírgula. Podem estar em outra aba. |
| `neural` ou `neural_pura` | Casos da forma neural pura. Vazio significa "não informado", não zero. |
| `contatos` | Contagem de contatos da linha, para planilhas sem a aba de contatos. Vazio significa "não informado". |

Campos adicionais: bairro, unidade, faixa etária, sexo, acompanhamento, formas clínicas, menores de 15 anos e grau de incapacidade 2.

### UBS sem latitude e longitude

Uma planilha pode trazer UBS que não estão na aba de coordenadas, por exemplo unidades acrescentadas depois. Elas continuam nos indicadores, nos filtros e na fila de UBS; ficam apenas fora do mapa. A importação avisa quantas são e nomeia as primeiras.

Há dois jeitos de posicioná-las:

1. **Na planilha**, acrescentando a unidade à aba que tem `Latitude` e `Longitude`, com o mesmo nome ou `ID_Unidade` usado na aba de dados.
2. **Em `backend/data/unidades.json`**, uma referência local de coordenadas por UBS, no mesmo espírito de `municipios.json`:

```json
{
  "unidades": [
    { "unidade": "UNIDADE DE SAÚDE DA FAMÍLIA VILINHA", "id_unidade": null, "latitude": -5.5301, "longitude": -47.4702 }
  ]
}
```

O arquivo já vem com as UBS da planilha atual que não têm coordenada, com `latitude` e `longitude` em branco, para serem preenchidas. Entradas sem coordenada válida são ignoradas. O `id_unidade` é opcional e tem prioridade sobre o nome. O arquivo é lido uma vez por processo: reinicie o backend após editá-lo.

Não invente coordenadas: uma UBS sem localização confiável no mapa é preferível a um ponto errado.

Registros sem localidade ou com datas inválidas são descartados e contabilizados no retorno. A importação é rejeitada quando não restam registros válidos. Ausência de data e de bimestre mantém a convenção legada de 2000; bimestres sem ano também usam 2000 como referência interna e recebem uma observação visível. Informe o ano antes de interpretar tendências.

Em bases agregadas, o filtro PB/MB fica desabilitado: selecionar uma classificação não permite atribuir corretamente os demais indicadores da mesma linha a ela. O gráfico continua mostrando as contagens PB/MB. Divergências entre PB + MB e casos novos são sinalizadas, preservando os números originais.

### Contatos domiciliares

A planilha pode ter uma aba **Contatos**, ao lado da aba de casos. Cada linha liga um contato a um caso. Contatos ficam separados: não entram em casos novos, mapa, gráficos nem sinais.

Aba de casos (a mesma de antes), com uma coluna a mais:

| Coluna | Uso |
|---|---|
| `id_caso` | Código anonimizado do caso. Cada linha identificada deve ter `casos_novos` = 1. |
| `unidade`, `forma_predominante` e demais | Sem mudança. |

Aba `Contatos`:

| Coluna | Obrigatória | Uso |
|---|---|---|
| `id_contato` | Sim | Código anonimizado da pessoa. Identifica a aba como aba de contatos. |
| `id_caso` | Sim | Caso ao qual o contato está vinculado. Vários contatos podem citar o mesmo caso. |
| `unidade` | Recomendada | UBS responsável. Se vazia, usa a UBS do caso vinculado. |
| `id_unidade`, `municipio`, `estado` | Não | Se vazios, vêm do caso vinculado. |
| `situacao_avaliacao` | Recomendada | `Avaliado`/`Examinado`/`Sim` → avaliado; `Pendente`/`Não avaliado`/`Não`/`Agendado` → pendente. Vazio → sem informação. Outros textos → outra situação. |
| `situacao_acompanhamento` | Não | Texto livre, exibido como informado. |

Regras: o contato é contado por vínculo contato-caso, e o painel mostra também as pessoas distintas. Linhas repetidas do mesmo contato para o mesmo caso são removidas. Se as repetições divergem, a primeira é mantida e a importação avisa. Contatos sem `id_contato` ou `id_caso` são descartados. Colunas como nome, CPF, CNS, telefone e endereço são ignoradas. Códigos com formato de CPF ou CNS fazem a importação ser recusada. Planilhas sem a aba de contatos continuam funcionando.

A fila de UBS mostra, em cada quadro, casos novos, casos de Neural Pura, contatos identificados, contatos investigados (avaliados, com o percentual da UBS) e contatos pendentes. As três UBS com mais contatos recebem o selo “1º/2º/3º em contatos”, e o quadro informa a posição de cada UBS. Há um terceiro critério de ordenação, **Mais contatos identificados** (desempate por casos novos), disponível quando a planilha informa contatos, pela aba ou pela coluna. Nos dois critérios originais, Neural Pura e contatos continuam fora da ordem. Dado não informado aparece como “—”.

A seção de contatos destaca as três UBS com mais contatos (clique para analisar a unidade). Na área final de gráficos, **Casos novos e contatos** mostra lado a lado, sem somar:

- indicadores do recorte: casos novos, contatos identificados (e pessoas distintas), contatos investigados (situação `avaliado`) e a UBS com mais contatos;
- barras agrupadas por período, casos novos × contatos, com visão acumulada. O contato é contado no mês de notificação do caso vinculado; contatos sem caso correspondente ficam fora do gráfico e são informados. Sem `id_caso` na aba de casos, esse gráfico não é exibido;
- barras por UBS ordenadas por contatos, em duas visões: casos novos × contatos e situação da investigação (avaliados, pendentes, sem informação). UBS com casos e sem contatos aparecem com zero contatos. Uma tabela traz os mesmos dados e a razão contatos/caso por UBS, apenas para comparação entre unidades.

`/analytics/contatos` devolve essa série em `comparativo_periodo` (`periodo`, `casos_novos`, `contatos`, `avaliados`, `pendentes`) e o número de `contatos_sem_periodo`.

O recorte por UBS e localidade usa a UBS do contato. Os recortes por forma clínica, período, bairro e sinais usam o caso vinculado e exigem `id_caso` na aba de casos.

#### Planilhas sem a aba de contatos

Quando a aba `Contatos` não existe mas a aba de casos traz uma coluna `contatos` com a contagem da linha, o painel entra em **modo agregado**. A importação avisa quantos contatos a coluna informa.

| | Modo detalhado (aba `Contatos`) | Modo agregado (coluna `contatos`) |
|---|---|---|
| Total de contatos | sim | sim |
| Contatos por UBS e por período | sim | sim |
| Avaliados, pendentes e outras situações | sim | **não** — aparecem como “—” |
| Pessoas distintas e casos com contatos | sim | **não** |
| Tabela de acompanhamento individual | sim | **não é exibida** |
| Visão “Investigação” no gráfico por UBS | sim | **não é oferecida** |

No modo agregado a contagem está na própria linha do caso, então ela acompanha **todos** os filtros, inclusive forma clínica, bairro e período, sem depender de `id_caso`. Os campos de situação vêm como `null` em `/analytics/contatos`, e `modo` identifica qual dos dois está em uso. Contatos continuam fora dos indicadores de casos nos dois modos.

## Mapa e indicadores

- Altura explícita e observação de redimensionamento corrigem o mapa vazio e mantêm o Leaflet sincronizado com o layout.
- Coordenadas válidas da planilha têm prioridade. Na ausência delas, o sistema procura nome normalizado e UF na referência local.
- A referência incluída contém **39 localidades**. Não representa cobertura nacional completa; correspondências ambíguas ou parciais não recebem coordenadas inventadas.
- Coordenadas inválidas e localidades não resolvidas são excluídas do mapa, mas seus casos continuam nos indicadores. O painel mostra a cobertura.
- O tamanho dos pontos e a camada de calor usam **casos novos**. A escala de calor é relativa ao recorte, não mede incidência nem risco individual.
- O total geral soma casos novos e acompanhamento, conforme o modelo legado; não representa necessariamente pessoas únicas.
- Municípios com casos são contados por município + UF, somente quando a contagem de casos novos é positiva.
- A variação mensal compara o último mês com o anterior apenas quando ambos têm registros e a base anterior é positiva. Bases bimestrais recebem “sem meses comparáveis”.
- Os sinais usam limiares exploratórios do protótipo. Não são um protocolo validado, não confirmam surtos e não substituem avaliação profissional. Flags de presença não são convertidas em contagens de pessoas.
- A proporção exploratória de grau 2 usa todos os casos novos como denominador; não equivale automaticamente a indicadores oficiais que dependem da informação sobre avaliação do grau.

Referências para validação técnica e epidemiológica: [Leaflet: dimensão do mapa](https://leafletjs.com/examples/quick-start/index.html), [Leaflet: invalidateSize](https://leafletjs.com/reference.html#map-invalidatesize), [Ministério da Saúde: indicadores de hanseníase](https://indicadoreshanseniase.aids.gov.br/), [Ministério da Saúde: situação epidemiológica](https://www.gov.br/saude/pt-br/assuntos/saude-de-a-a-z/h/hanseniase/situacao-epidemiologica). A referência municipal local preexistente deve ter sua procedência e atualização verificadas antes de uso operacional.

## Arquitetura e configuração

- `frontend/src/components/Upload.tsx`: entrada, validação inicial e demonstração.
- `frontend/src/components/Dashboard.tsx`: filtros, estados de carregamento, recuperação de erros e indicadores.
- `frontend/src/components/HeatMap.tsx`: mapa, cobertura e controles.
- `backend/services/excel_parser.py`: normalização e validação.
- `backend/services/geocoding.py`: resolução local de coordenadas.
- `backend/data/unidades.json`: coordenadas por UBS, preenchidas pela equipe.
- `backend/services/analytics.py`: agregações e sinais exploratórios.
- `backend/services/contacts.py`: aba de contatos, vínculo com os casos e indicadores.
- `backend/services/data_store.py`: armazenamento compartilhado em memória.
- `backend/gerar_planilha_exemplo.py`: gera a planilha de exemplo com dados sintéticos.

O frontend usa `/api` por padrão, encaminhado pelo Vite para `http://127.0.0.1:8000`. Isso cobre todos os endpoints, inclusive bairros, unidades e demonstração. Para outro destino, copie `frontend/.env.example` para `.env.local` e configure `VITE_API_URL` antes de iniciar ou compilar.

Em hospedagem estática, configure um proxy reverso para `/api` e fallback das rotas para `index.html`, ou defina a URL pública da API no build. Configure `CORS_ORIGINS` no backend com as origens permitidas separadas por vírgulas. A configuração padrão permite as duas origens locais de desenvolvimento.

| Método | Rota | Função |
|---|---|---|
| POST | `/upload` | Importa Excel; formulário `file` e flag `demonstracao` opcional |
| GET | `/exemplo` | Gera planilha sintética sem alterar a base |
| GET | `/status` | Estado da base, nome do arquivo, flag de demonstração e observações |
| GET | `/casos` | Registros filtrados |
| GET | `/bairros`, `/unidades` | Opções de filtros |
| GET | `/analytics/resumo` | Resumo e séries |
| GET | `/analytics/mapa` | Pontos agregados |
| GET | `/analytics/alertas` | Sinais exploratórios |
| GET | `/analytics/contatos` | Contatos do recorte; `modo` diz se vêm da aba ou da coluna agregada |

Filtros: estado, município, bairro, unidade, id da unidade, bimestre, forma predominante, flags de menores de 15/grau 2, classificação e datas.

## Verificação

```powershell
cd frontend
npm run typecheck
npm run build
```

O projeto não possui suíte automatizada nem ESLint configurado. As alterações são verificadas com compilação e com testes de integração em uma instância local isolada.

A inspeção visual em navegador é manual; o roteiro abaixo cobre essa verificação. O suporte a XLS está declarado nas dependências, mas a integração foi exercitada com XLSX.

Roteiro manual: importar demonstração, abrir mapa, consultar ponto, alternar calor, centralizar, filtrar município, limpar filtros, experimentar um recorte vazio, importar arquivo inválido e conferir a preservação da base. Repetir em tela estreita e após redimensionar a janela.

## Limites antes de um piloto real

Este é um protótipo acadêmico. A base é compartilhada, sem autenticação, e desaparece ao reiniciar o processo. Não execute múltiplos workers com armazenamento em memória. O mapa de fundo depende de acesso à internet (OpenStreetMap); coordenadas e contagens não são enviadas a um serviço de geocodificação.

Para um piloto: autenticação e autorização, isolamento por organização, banco de dados, trilha de auditoria, governança dos dados de saúde, referência geográfica revisada, testes automatizados e validação dos indicadores com a equipe responsável.
