export const ZARA_AGENTES = Object.freeze({
  captacao_imobi: {
    id: 'captacao_imobi',
    nome: 'Avaliador & Captação',
    curto: 'Captação',
    descricao: 'Compara valor por m² e sinaliza imóveis em estoque parado há mais de 40 dias.',
    plano: 'pro',
    tabAlvo: 'captacao_imobi',
    cor: '#10b981',
    palavrasChave: ['captação', 'captacao', 'avaliar imóvel', 'avaliação', 'valor por m²', 'preço por m²', 'bairro', 'estoque parado', 'exclusividade'],
    comando:
      'Compare valores por m² por bairro e tipologia, identifique imóveis com mais de 40 dias em estoque e sugira um roteiro de captação exclusiva.',
  },
  juridico_imobi: {
    id: 'juridico_imobi',
    nome: 'Jurídico & Financiamento',
    curto: 'Jurídico',
    descricao: 'Organiza documentos e pré-análise de financiamento, MCMV, Caixa e composição de renda.',
    plano: 'plus',
    tabAlvo: 'juridico_imobi',
    cor: '#38bdf8',
    palavrasChave: ['jurídico', 'juridico', 'matrícula', 'matricula', 'certidão', 'certidao', 'mcmv', 'minha casa', 'caixa', 'fgts', 'renda familiar', 'financiamento'],
    comando:
      'Monte o checklist de matrícula e certidões, a pré-análise MCMV/Caixa com parâmetros vigentes e a composição de renda familiar disponível.',
  },
  comissoes_vgv: {
    id: 'comissoes_vgv',
    nome: 'Financeiro & VGV',
    curto: 'VGV',
    descricao: 'Projeta VGV e comissões, acompanha splits, repasses de construtora e metas mensais.',
    plano: 'plus',
    tabAlvo: 'financeiro',
    cor: '#f59e0b',
    palavrasChave: ['comissão', 'comissao', 'comissões', 'comissoes', 'vgv', 'repasse', 'construtora', 'meta mensal', 'comissionamento'],
    comando:
      'Projete o VGV e as comissões com os percentuais cadastrados, destaque repasses pendentes e compare o resultado com a meta mensal.',
  },
  pos_venda_imobi: {
    id: 'pos_venda_imobi',
    nome: 'Pós-Venda & Carteira',
    curto: 'Pós-venda',
    descricao: 'Organiza entrega de chaves, vistoria, marcos de compra/escritura e oportunidades da carteira.',
    plano: 'plus',
    tabAlvo: 'pos_venda',
    cor: '#0d9488',
    palavrasChave: ['pós-venda', 'pos-venda', 'pos venda', 'entrega de chaves', 'vistoria', 'aniversário de compra', 'escritura', 'upgrade', 'carteira ativa'],
    comando:
      'Liste pendências de entrega de chaves e vistoria, próximos marcos de compra/escritura e oportunidades de relacionamento já sinalizadas na carteira.',
  },
  trafego_criativos: {
    id: 'trafego_criativos',
    nome: 'Growth & Lançamentos',
    curto: 'Criativos',
    descricao: 'Rascunha anúncios e ganchos locais para Meta Ads, Instagram e WhatsApp com fatos confirmados.',
    plano: 'pro',
    tabAlvo: 'marketing',
    cor: '#0284c7',
    palavrasChave: ['tráfego', 'trafego', 'criativo', 'criativos', 'anúncio', 'anuncio', 'meta ads', 'instagram', 'lançamento', 'lancamento', 'gancho local', 'copy'],
    comando:
      'Crie rascunhos de copy para Meta Ads, Instagram e WhatsApp usando apenas dados confirmados dos imóveis e do empreendimento.',
  },
});

export const LISTA_ZARA_AGENTES = Object.freeze(Object.values(ZARA_AGENTES));

export const ZARA_ATALHOS_1_CLIQUE = Object.freeze(
  LISTA_ZARA_AGENTES.map((agente) => ({
    id: `atalho_${agente.id}`,
    agenteId: agente.id,
    rotulo: agente.curto,
    comando: agente.comando,
  })),
);

export const ZARA_FALLBACK = Object.freeze({
  id: 'fallback',
  nome: 'Zara · triagem',
  resumoExecutivo:
    'Não identifiquei uma especialidade com segurança. Escolha um agente ou descreva se precisa de captação, jurídico/financiamento, VGV, pós-venda ou criativos.',
});
