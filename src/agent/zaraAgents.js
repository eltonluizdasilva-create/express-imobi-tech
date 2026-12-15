import { ZARA_AGENTES, ZARA_FALLBACK } from '../config/zaraAgentsConfig.js';

const CAMPOS_PRECO = ['valorVenda', 'valorImovel', 'precoVenda', 'preco', 'valor'];
const CAMPOS_AREA = ['areaUtil', 'areaConstruida', 'metragem', 'area'];

function numero(valor) {
  if (typeof valor === 'number') return Number.isFinite(valor) ? valor : 0;
  const texto = String(valor ?? '').trim().replace(/[^\d,.-]/g, '');
  if (!texto) return 0;
  const normalizado = texto.includes(',')
    ? texto.replace(/\./g, '').replace(',', '.')
    : texto;
  const resultado = Number(normalizado);
  return Number.isFinite(resultado) ? resultado : 0;
}

function primeiroNumero(item, campos) {
  for (const campo of campos) {
    const valor = numero(item?.[campo]);
    if (valor > 0) return valor;
  }
  return 0;
}

function dataDe(valor) {
  if (!valor) return null;
  if (typeof valor.toDate === 'function') return valor.toDate();
  if (typeof valor.toMillis === 'function') return new Date(valor.toMillis());
  const data = new Date(valor);
  return Number.isNaN(data.getTime()) ? null : data;
}

function diasDesde(valor, hoje = new Date()) {
  const data = dataDe(valor);
  return data ? Math.max(0, Math.floor((hoje.getTime() - data.getTime()) / 86400000)) : null;
}

function fechado(item) {
  return ['vendido', 'alugado', 'inativo', 'cancelado', 'perdido'].includes(
    String(item?.status || '').toLocaleLowerCase('pt-BR'),
  );
}

function resultadoBase(id, resumoExecutivo, {
  alertas = [],
  dadosGrafico = [],
  tabelaResumo = [],
  acaoRecomendada = null,
  resposta = resumoExecutivo,
} = {}) {
  return {
    agenteId: id,
    agenteNome: ZARA_AGENTES[id]?.nome || ZARA_FALLBACK.nome,
    resumoExecutivo,
    resposta,
    alertas,
    dadosGrafico,
    tabelaResumo,
    acaoRecomendada,
  };
}

export function executarAgenteCaptacao({ comando = '', dadosOperacao = {}, contexto = {} } = {}) {
  const hoje = dataDe(contexto.agora) || new Date();
  const imoveis = (dadosOperacao.imoveis || []).filter((item) => item && !fechado(item));
  const grupos = new Map();
  for (const imovel of imoveis) {
    const preco = primeiroNumero(imovel, CAMPOS_PRECO);
    const area = primeiroNumero(imovel, CAMPOS_AREA);
    if (!preco || !area) continue;
    const bairro = String(imovel.bairro || 'Bairro não informado').trim();
    const tipologia = String(imovel.tipo || imovel.tipologia || imovel.categoria || 'Tipologia não informada').trim();
    const chave = `${bairro.toLocaleLowerCase('pt-BR')}|${tipologia.toLocaleLowerCase('pt-BR')}`;
    const grupo = grupos.get(chave) || { bairro, tipologia, precosM2: [] };
    grupo.precosM2.push(preco / area);
    grupos.set(chave, grupo);
  }

  const comparativos = [...grupos.values()].map((grupo) => ({
    bairro: grupo.bairro,
    tipologia: grupo.tipologia,
    amostras: grupo.precosM2.length,
    valorMedioM2: Math.round(grupo.precosM2.reduce((soma, valor) => soma + valor, 0) / grupo.precosM2.length),
  }));
  const parados = imoveis
    .map((imovel) => ({
      bairro: String(imovel.bairro || 'Bairro não informado'),
      tipologia: String(imovel.tipo || imovel.tipologia || 'Tipologia não informada'),
      dias: Number.isFinite(Number(imovel.diasParado ?? imovel.diasEmEstoque))
        ? Number(imovel.diasParado ?? imovel.diasEmEstoque)
        : diasDesde(imovel.atualizadoEm || imovel.criadoEm || imovel.dataCadastro, hoje),
    }))
    .filter((imovel) => imovel.dias !== null && imovel.dias > 40);

  const alertas = [];
  if (!comparativos.length) alertas.push('Não há comparáveis com preço e área válidos; não foi estimado valor por m².');
  if (parados.length) alertas.push(`${parados.length} imóvel(is) ativo(s) estão em estoque há mais de 40 dias.`);
  const roteiro =
    'Roteiro de exclusividade: confirme objetivo e prazo do proprietário; apresente comparáveis reais do mesmo bairro e tipologia; alinhe preço, divulgação e acompanhamento; formalize autorização e condições por escrito. Não prometa preço de venda ou prazo.';
  const resumo = `${comparativos.length} grupo(s) comparável(is) calculado(s) e ${parados.length} imóvel(is) ativo(s) acima de 40 dias.`;
  return resultadoBase('captacao_imobi', resumo, {
    alertas,
    dadosGrafico: comparativos.map((item) => ({ label: `${item.bairro} · ${item.tipologia}`, valor: item.valorMedioM2 })),
    tabelaResumo: [
      ...comparativos.map((item) => ({ tipo: 'Comparável', ...item })),
      ...parados.map((item) => ({ tipo: 'Estoque parado', ...item, sugestao: 'Revalidar preço, disponibilidade, apresentação e estratégia com o proprietário.' })),
    ],
    acaoRecomendada: { rotulo: 'Revisar carteira de captação', tabAlvo: 'captacao_imobi' },
    resposta: `${resumo}\n${roteiro}${comando ? '\nPedido recebido: análise limitada aos dados cadastrados.' : ''}`,
  });
}

export function executarAgenteJuridico({ dadosOperacao = {}, contexto = {} } = {}) {
  const checklist = [
    'Matrícula atualizada e conferida no Registro de Imóveis competente.',
    'Certidões pessoais dos vendedores e cônjuges, conforme o caso.',
    'Certidões fiscais e trabalhistas aplicáveis ao vendedor.',
    'Certidão de débitos municipais e situação de IPTU.',
    'Condomínio: declaração de quitação e dados do síndico/administradora.',
    'Ônus, indisponibilidades, ações e restrições da matrícula.',
    'Documentos pessoais e estado civil dos compradores e vendedores.',
    'Instrumento de compra, financiamento e condições de pagamento conferidos.',
    'FGTS: confirmar saldo, tempo de contribuição e elegibilidade do comprador/imóvel na regra vigente.',
  ];
  const composicoes = (dadosOperacao.leads || []).map((lead, indice) => {
    const rendaFamiliarInformada = numero(lead.rendaFamiliar);
    const rendaTitular = [lead.rendaTitular, lead.renda, lead.rendaMensal].map(numero).find((valor) => valor > 0) || 0;
    const rendasComplementares = [lead.rendaConjuge, lead.rendaSegundoProponente, lead.rendaComponente]
      .map(numero)
      .filter((valor) => valor > 0);
    const rendaFamiliar = rendaFamiliarInformada || rendaTitular + rendasComplementares.reduce((soma, valor) => soma + valor, 0);
    return rendaFamiliar > 0
      ? { indice: indice + 1, rendaTitular, rendasComplementares, rendaFamiliar }
      : null;
  }).filter(Boolean);
  const parametros = contexto.parametrosCredito || null;
  const referencia = dataDe(contexto.agora) || new Date();
  const inicioVigencia = dataDe(parametros?.vigenciaInicio);
  const fimVigencia = dataDe(parametros?.vigenciaFim);
  const parametrosVigentes = Boolean(
    parametros?.validado === true &&
    (!inicioVigencia || inicioVigencia <= referencia) &&
    (!fimVigencia || fimVigencia >= referencia),
  );
  const mcmv = parametros?.mcmv || {};
  const alertas = [];
  if (!parametrosVigentes) {
    alertas.push('Tetos de renda, valor do imóvel e subsídio MCMV/Caixa não foram confirmados por parâmetros oficiais vigentes; não use defaults provisórios para enquadramento.');
  }
  if (!composicoes.length) alertas.push('Não há renda familiar registrada para compor uma pré-análise.');
  const tabelaResumo = checklist.map((documento, indice) => ({ etapa: indice + 1, verificacao: documento }));
  if (parametrosVigentes) {
    tabelaResumo.push(
      { etapa: 'MCMV', verificacao: 'Parâmetros validados', fonte: parametros.fonte || parametros.versao || 'Firestore', tetoFaixa1: mcmv.faixa1Renda ?? null, tetoFaixa2: mcmv.faixa2Renda ?? null, tetoFaixa3: mcmv.faixa3Renda ?? null, subsidioMaximo: mcmv.subsidioMax ?? null },
    );
  }
  tabelaResumo.push(...composicoes.map((item) => ({
    etapa: 'Renda familiar',
    verificacao: `Composição ${item.indice}`,
    rendaTitular: item.rendaTitular || null,
    rendasComplementares: item.rendasComplementares,
    rendaTotalAgregada: item.rendaFamiliar,
  })));
  return resultadoBase(
    'juridico_imobi',
    `Checklist documental preparado; ${composicoes.length} composição(ões) de renda encontrada(s).`,
    {
      alertas,
      dadosGrafico: composicoes.map((item) => ({
        label: `Composição ${item.indice}`,
        valor: item.rendaFamiliar,
      })),
      tabelaResumo,
      acaoRecomendada: { rotulo: 'Conferir documentação e parâmetros oficiais', tabAlvo: 'juridico_imobi' },
      resposta: 'Use o checklist como triagem, não como parecer jurídico nem aprovação de crédito. Confirme regras, teto de renda, subsídio e uso do FGTS diretamente nas fontes oficiais da Caixa/Ministério antes de orientar uma proposta.',
    },
  );
}

export function executarAgenteComissoes({ dadosOperacao = {}, contexto = {} } = {}) {
  const propostas = dadosOperacao.propostas || [];
  const fechadas = propostas.filter((item) =>
    ['fechado', 'ganho', 'vendido', 'concluido', 'concluído'].includes(
      String(item.status || '').toLocaleLowerCase('pt-BR'),
    ),
  );
  const vgv = fechadas.reduce((soma, item) => soma + primeiroNumero(item, ['valorVenda', 'valorImovel', 'valor', 'valorProposta']), 0);
  const negocios = fechadas.map((item) => {
    const valorDireto = primeiroNumero(item, ['valorComissao', 'comissaoValor']);
    if (valorDireto) return { item, base: primeiroNumero(item, ['valorVenda', 'valorImovel', 'valor', 'valorProposta']), comissao: valorDireto };
    const percentual = numero(item.percentualComissao ?? item.comissaoPercentual);
    const base = primeiroNumero(item, ['valorVenda', 'valorImovel', 'valor', 'valorProposta']);
    return {
      item,
      base,
      comissao: percentual > 0 && base > 0 ? base * (percentual > 1 ? percentual / 100 : percentual) : 0,
    };
  });
  const valorComissao = negocios.reduce((soma, negocio) => soma + negocio.comissao, 0);
  const repassesDasPropostas = propostas.flatMap((item) => [
    ...(Array.isArray(item.repasses) ? item.repasses : []),
    ...(item.repasse && typeof item.repasse === 'object' ? [item.repasse] : []),
  ]);
  const repassesDoFinanceiro = (dadosOperacao.financeiro || []).filter((item) =>
    /repasse|comiss/i.test(String(item.descricao || item.tipoLancamento || '')) && item.status,
  );
  const repasses = [
    ...(dadosOperacao.repasses || []),
    ...repassesDasPropostas,
    ...repassesDoFinanceiro,
  ];
  const statusConcluidos = ['pago', 'concluido', 'concluído', 'recebido', 'repassado', 'liquidado', 'efetuado', 'finalizado'];
  const pendentes = repasses.filter((item) => {
    const status = String(item.status || '').toLocaleLowerCase('pt-BR');
    return status && !statusConcluidos.includes(status);
  });
  const semStatus = repasses.filter((item) => !String(item.status || '').trim());
  const meta = numero(contexto.metaVgvMensal || contexto.metaMensalVgv);
  const progresso = meta > 0 ? Math.min(100, Math.round(vgv / meta * 100)) : null;
  const percentual = (valor) => {
    const n = numero(valor);
    return n === 0 ? null : n <= 1 ? n * 100 : n;
  };
  const split = negocios.map(({ item, base, comissao }) => {
    const imobiliariaPct = percentual(item.splitImobiliaria ?? item.percentualImobiliaria);
    const captadorPct = percentual(item.splitCaptador ?? item.percentualCaptador);
    const vendedorPct = percentual(item.splitVendedor ?? item.percentualVendedor);
    return {
      vgv: base,
      comissao,
      imobiliariaPct,
      captadorPct,
      vendedorPct,
      imobiliariaValor: imobiliariaPct === null ? null : comissao * imobiliariaPct / 100,
      captadorValor: captadorPct === null ? null : comissao * captadorPct / 100,
      vendedorValor: vendedorPct === null ? null : comissao * vendedorPct / 100,
      splitTotal: [imobiliariaPct, captadorPct, vendedorPct].every((valor) => valor !== null)
        ? imobiliariaPct + captadorPct + vendedorPct
        : null,
    };
  });
  const semSplit = split.some((item) => item.imobiliariaPct === null || item.captadorPct === null || item.vendedorPct === null);
  const alertas = [];
  if (!fechadas.length) alertas.push('Nenhuma proposta fechada foi identificada; VGV realizado permanece em zero.');
  if (semSplit) alertas.push('Há negócio sem percentuais de split completos; a distribuição entre imobiliária, captador e vendedor não foi presumida.');
  if (split.some((item) => item.splitTotal !== null && Math.abs(item.splitTotal - 100) > 0.01)) {
    alertas.push('Há split cadastrado que não totaliza 100%; confira as regras do negócio antes de liberar o repasse.');
  }
  if (pendentes.length) alertas.push(`${pendentes.length} repasse(s) ainda não consta(m) como pago(s)/recebido(s).`);
  if (semStatus.length) alertas.push(`${semStatus.length} registro(s) de repasse sem status; confirme antes de considerar como pendente ou concluído.`);
  if (!repasses.length) alertas.push('Não há registros estruturados de repasse; confirme os lançamentos no Financeiro.');
  if (!meta) alertas.push('Meta mensal de VGV não cadastrada; percentual de atingimento indisponível.');
  return resultadoBase(`comissoes_vgv`, `VGV fechado: R$ ${vgv.toLocaleString('pt-BR')}; comissão registrada/calculável: R$ ${valorComissao.toLocaleString('pt-BR')}.`, {
    alertas,
    dadosGrafico: [
      { label: 'VGV fechado', valor: vgv },
      ...(meta ? [{ label: 'Meta mensal', valor: meta }] : []),
    ],
    tabelaResumo: [
      { indicador: 'Negócios fechados', valor: fechadas.length },
      { indicador: 'VGV fechado', valor: vgv },
      { indicador: 'Comissão registrada/calculável', valor: valorComissao },
      { indicador: 'Repasses pendentes', valor: pendentes.length },
      ...(progresso === null ? [] : [{ indicador: 'Atingimento da meta', valor: `${progresso}%` }]),
      ...split.map((item) => ({ indicador: 'Split do negócio', ...item })),
      ...pendentes.slice(0, 20).map((item) => ({
        indicador: 'Repasse pendente',
        construtora: item.construtora || item.empreendimento || 'Construtora não informada',
        valor: primeiroNumero(item, ['valorRepasse', 'valor', 'comissaoValor']),
        dataPrevista: item.dataPrevista || item.dataVencimento || null,
        status: item.status,
      })),
    ],
    acaoRecomendada: { rotulo: 'Conferir splits e repasses', tabAlvo: 'financeiro' },
  });
}

export function executarAgentePosVenda({ dadosOperacao = {}, contexto = {} } = {}) {
  const hoje = dataDe(contexto.agora) || new Date();
  const carteira = [...(dadosOperacao.propostas || []), ...(dadosOperacao.posVenda || [])];
  const marcos = [];
  for (const item of carteira) {
    const dataCompra = dataDe(item.dataCompra || item.dataVenda || item.dataEscritura || item.escrituraEm);
    if (!dataCompra) continue;
    for (const anos of [1, 3, 5]) {
      const marco = new Date(dataCompra);
      marco.setFullYear(marco.getFullYear() + anos);
      const falta = Math.ceil((marco.getTime() - hoje.getTime()) / 86400000);
      if (falta >= 0 && falta <= 45) marcos.push({ marco: `${anos} ano(s)`, dias: falta, mes: marco.getMonth() + 1 });
    }
  }
  const pendentesVistoria = (dadosOperacao.vistorias || []).filter((item) =>
    !['concluida', 'concluída', 'entregue', 'finalizada'].includes(String(item.status || '').toLocaleLowerCase('pt-BR')),
  );
  const oportunidades = carteira.filter((item) =>
    item.sinalUpgrade === true ||
    item.interesseInvestimento === true ||
    item.buscaNovoImovel === true ||
    ['upgrade', 'investimento'].includes(String(item.oportunidadeCarteira || '').toLowerCase()),
  );
  const checklist = ['Confirmar vistoria final e registro de ocorrências.', 'Validar quitação e documentos de entrega.', 'Agendar entrega das chaves e registrar o termo de recebimento.', 'Confirmar contatos de assistência e garantias aplicáveis.'];
  return resultadoBase('pos_venda_imobi', `${marcos.length} marco(s) de relacionamento nos próximos 45 dias e ${pendentesVistoria.length} vistoria(s)/entrega(s) pendente(s).`, {
    alertas: [
      ...(pendentesVistoria.length ? [`${pendentesVistoria.length} vistoria(s) ou entrega(s) aguardam conclusão.`] : []),
      ...(carteira.length && !marcos.length ? ['Nenhum marco de compra/escritura nos próximos 45 dias foi identificado.'] : []),
      ...(!carteira.length ? ['Carteira de pós-venda sem registros disponíveis.'] : []),
      ...(oportunidades.length ? [`${oportunidades.length} oportunidade(s) explícita(s) de upgrade/investimento sinalizada(s) na carteira.`] : []),
    ],
    dadosGrafico: [{ label: 'Marcos próximos', valor: marcos.length }, { label: 'Pendências de vistoria', valor: pendentesVistoria.length }],
    tabelaResumo: [
      ...marcos.map((item) => ({ tipo: 'Marco de relacionamento', ...item })),
      ...pendentesVistoria.map((item) => ({ tipo: 'Vistoria/entrega pendente', situacao: item.status || 'Não informada' })),
      ...oportunidades.map((item) => ({ tipo: 'Oportunidade de relacionamento', sinal: item.oportunidadeCarteira || (item.sinalUpgrade ? 'upgrade' : 'investimento') })),
      ...checklist.map((item, indice) => ({ tipo: 'Entrega de chaves', etapa: indice + 1, tarefa: item })),
    ],
    acaoRecomendada: { rotulo: 'Revisar agenda de pós-venda', tabAlvo: 'pos_venda' },
    resposta: 'Oportunidades de upgrade ou investimento devem ser sugeridas somente quando houver sinal confirmado de necessidade na carteira; não inferi intenção de compra a partir de dados ausentes.',
  });
}

export function executarAgenteTrafego({ dadosOperacao = {} } = {}) {
  const imoveis = (dadosOperacao.imoveis || []).filter((item) => !fechado(item));
  const rascunhos = imoveis.slice(0, 5).map((imovel) => {
    const bairro = String(imovel.bairro || '[bairro confirmado]');
    const tipo = String(imovel.tipo || imovel.tipologia || '[tipo de imóvel]');
    const empreendimento = String(imovel.empreendimento || imovel.condominio || '').trim();
    const area = primeiroNumero(imovel, CAMPOS_AREA);
    const valor = primeiroNumero(imovel, CAMPOS_PRECO);
    const fatos = [
      tipo,
      ...(empreendimento ? [empreendimento] : []),
      bairro,
      ...(area ? [`${area} m²`] : []),
      ...(valor ? [`R$ ${valor.toLocaleString('pt-BR')}`] : []),
    ];
    return `Uma nova possibilidade de ${fatos.join(' · ')}. Quer receber os detalhes confirmados e avaliar se combina com o que você procura?`;
  });
  const exemplo = imoveis[0];
  const copy = rascunhos[0] || 'Conheça uma nova possibilidade no bairro [bairro confirmado]. Quer receber os detalhes do imóvel?';
  return resultadoBase('trafego_criativos', `${imoveis.length} imóvel(is) ativo(s) disponível(is) para rascunhos de campanha.`, {
    alertas: [
      ...(!exemplo ? ['Sem imóvel ativo no catálogo; use campos editáveis e confirme todos os dados antes de publicar.'] : []),
      'Rascunho para revisão humana: não publicar automaticamente, não inventar escassez, valorização, preço ou condições.',
    ],
    dadosGrafico: [{ label: 'Imóveis ativos no catálogo', valor: imoveis.length }],
    tabelaResumo: rascunhos.length
      ? rascunhos.flatMap((texto, indice) => [
          { canal: 'Meta Ads / Instagram', imovel: indice + 1, copy: texto },
          { canal: 'WhatsApp', imovel: indice + 1, copy: texto },
        ])
      : [{ canal: 'Meta Ads / Instagram', copy }, { canal: 'WhatsApp', copy }],
    acaoRecomendada: { rotulo: 'Revisar rascunho de campanha', tabAlvo: 'marketing' },
  });
}

export function executarFallbackZara() {
  return {
    agenteId: ZARA_FALLBACK.id,
    agenteNome: ZARA_FALLBACK.nome,
    resumoExecutivo: ZARA_FALLBACK.resumoExecutivo,
    resposta: ZARA_FALLBACK.resumoExecutivo,
    alertas: [],
    dadosGrafico: [],
    tabelaResumo: [],
    acaoRecomendada: null,
  };
}

export const REGISTRO_AGENTES_ZARA = Object.freeze({
  captacao_imobi: executarAgenteCaptacao,
  juridico_imobi: executarAgenteJuridico,
  comissoes_vgv: executarAgenteComissoes,
  pos_venda_imobi: executarAgentePosVenda,
  trafego_criativos: executarAgenteTrafego,
});
