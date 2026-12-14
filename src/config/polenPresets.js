export const DEFAULT_POLEN_PRESET_ID = 'imobiliario_padrao';

export const POLEN_PRESET_PADRAO = Object.freeze({
  presetId: DEFAULT_POLEN_PRESET_ID,
  nomeEmpresa: 'Express Imobi Tech',
  ativa: true,
  nomeAssistente: 'Pólen',
  provider: 'deepseek',
  imobiliaria: {
    nome: 'Express Imobi Tech',
    cidade: '',
    endereco: '',
    cnpj: '',
    site: '',
    whatsappTransbordo: '',
    whatsappSecundario: '',
    horarioHumano: 'Segunda a sexta das 08h às 18h, sábado das 08h às 12h',
    tomDeVoz: 'Acolhedor, próximo, direto e consultivo (mensagens curtas de WhatsApp sem textão)',
  },
  baseLocalConfirmada: {
    ativa: false,
    cidade: '',
    regiao: '',
    empreendimentos: [],
    diferenciais: [],
  },
  campanhaAtiva: {
    id: 'CAMPANHA_VIP',
    ativa: false,
    nome: '',
    construtora: '',
    status: '',
    bairro: '',
    descricaoSensorial: '',
    fotos: [],
    linkLocalizacao: '',
    diferenciais: [],
    regraPreco: '',
  },
  regrasAtendimento: {
    maxBaloes: 2,
    umaPerguntaNoUltimoBalao: true,
    semSimulacaoCaixaNoPrimeiroContato: true,
    semLinkDiretoConstrutora: true,
    focoDesejoEntornoValorizacao: true,
    acolherPrimeiroImovelMcmv: true,
    coletaNaturalNomeCompleto: true,
  },
  recursos: {
    consultarHistoricoCrm: true,
    enriquecimentoGoogle: true,
    transcreverAudioRecebido: false,
    responderComAudio: 'nunca',
  },
});

export const POLEN_PRESET_OPTIONS = Object.freeze([
  { id: DEFAULT_POLEN_PRESET_ID, label: 'Imobiliário padrão · Express Imobi Tech' },
  { id: 'hubner_imoveis', label: 'Hubner Imóveis · Realiza / Araguari' },
]);

export const POLEN_PRESETS_PADRAO = Object.freeze({
  [DEFAULT_POLEN_PRESET_ID]: POLEN_PRESET_PADRAO,
});
