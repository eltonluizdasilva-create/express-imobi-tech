/**
 * src/data/polenPresets.js
 * ============================================================================
 * Schema canônico, normalizadores e presets da arquitetura híbrida da Pólen
 * (Core Geral + Camada Específica por tenant em `oficinas/{oficinaId}`).
 * ============================================================================
 */

export const OPCOES_RESPONDER_AUDIO = Object.freeze([
  'nunca',
  'quando_receber_audio',
  'sempre',
]);

export const DEFAULT_POLEN_CONFIG = Object.freeze({
  ativa: true,
  provider: 'deepseek',
  imobiliaria: {
    nome: '',
    cidade: '',
    endereco: '',
    cnpj: '',
    site: '',
    whatsappTransbordo: '',
    whatsappSecundario: '',
    horarioHumano: 'Segunda a sexta das 08h às 18h, sábado das 08h às 12h',
    tomDeVoz:
      'Acolhedor, próximo, direto e consultivo (mensagens curtas de WhatsApp sem textão)',
  },
  campanhaAtiva: {
    ativa: false,
    nome: '',
    construtora: '',
    status: '',
    diferenciais: [],
    regraPreco: '',
  },
  recursos: {
    consultarHistoricoCrm: true,
    enriquecimentoGoogle: false,
    transcreverAudioRecebido: false,
    responderComAudio: 'nunca',
  },
});

export const HUBNER_OFICINA_ID = 'hubner_imoveis';

export const HUBNER_POLEN_CONFIG = Object.freeze({
  ativa: true,
  provider: 'deepseek',
  imobiliaria: {
    nome: 'Hubner Imóveis',
    cidade: 'Araguari - MG',
    endereco: 'Rua Uberaba, 551, Centro - Araguari/MG, CEP 38440-252',
    cnpj: '36.366.202/0001-07',
    site: 'https://hubnerimoveis.com.br',
    whatsappTransbordo: '5534988588613',
    whatsappSecundario: '5534988943810',
    horarioHumano: 'Segunda a sexta das 08h às 18h, sábado das 08h às 12h',
    tomDeVoz:
      'Acolhedor, próximo, direto e consultivo (jeito mineiro profissional, mensagens curtas de WhatsApp sem textão)',
  },
  campanhaAtiva: {
    ativa: true,
    nome: 'Breve Lançamento Realiza Construtora - Araguari',
    construtora: 'Realiza Construtora',
    status: 'Pré-lançamento (Lista VIP aberta antes da tabela oficial)',
    diferenciais: [
      'Condomínio fechado de apartamentos em Araguari/MG',
      'Localização estratégica: a 2 minutos do Supermercado Bahamas',
      'Enquadrado no programa Minha Casa Minha Vida (MCMV)',
      'Financiamento facilitado pela Caixa Econômica Federal',
      'Possibilidade de uso de FGTS e subsídio do governo conforme análise de renda',
    ],
    regraPreco:
      'Ainda não existe tabela oficial liberada. Nunca inventar valores de parcelas, metragem, entrada ou data de entrega. Explicar que quem entra na Lista VIP da Hubner Imóveis recebe a tabela em primeira mão e tem prioridade na escolha das unidades no lançamento.',
  },
  recursos: {
    consultarHistoricoCrm: true,
    enriquecimentoGoogle: true,
    transcreverAudioRecebido: false,
    responderComAudio: 'nunca',
  },
});

/** Limpa links colados em formato Markdown `[https://...](https://...)`. */
export function limparUrlMarkdown(valor) {
  const texto = String(valor ?? '').trim();
  if (!texto) return '';
  const md = texto.match(/^\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)$/i);
  if (md) return md[2].trim();
  return texto;
}

function textoLimpo(valor, fallback = '') {
  if (valor === null || valor === undefined) return fallback;
  const s = String(valor).trim();
  return s || fallback;
}

/**
 * Normaliza qualquer objeto parcial `polenConfig` vindo do Firestore ou da UI,
 * garantindo todos os sub-blocos (`imobiliaria`, `campanhaAtiva`, `recursos`).
 */
export function normalizarPolenConfig(bruto = {}, dadosImobiliariaFallback = {}) {
  const src = bruto && typeof bruto === 'object' ? bruto : {};
  const imobSrc = src.imobiliaria && typeof src.imobiliaria === 'object' ? src.imobiliaria : {};
  const campSrc = src.campanhaAtiva && typeof src.campanhaAtiva === 'object' ? src.campanhaAtiva : {};
  const recSrc = src.recursos && typeof src.recursos === 'object' ? src.recursos : {};

  const fb = dadosImobiliariaFallback && typeof dadosImobiliariaFallback === 'object'
    ? dadosImobiliariaFallback
    : {};

  const diferenciaisBrutos = Array.isArray(campSrc.diferenciais)
    ? campSrc.diferenciais
    : typeof campSrc.diferenciais === 'string'
      ? campSrc.diferenciais.split(/\r?\n/)
      : [];

  const diferenciais = diferenciaisBrutos
    .map((d) => String(d ?? '').trim())
    .filter(Boolean)
    .slice(0, 20);

  const responderAudio = OPCOES_RESPONDER_AUDIO.includes(recSrc.responderComAudio)
    ? recSrc.responderComAudio
    : 'nunca';

  const providerBruto = String(src.provider || '').trim().toLowerCase();
  const provider = ['deepseek', 'gemini', 'groq', 'zhipu', 'siliconflow'].includes(providerBruto)
    ? providerBruto
    : DEFAULT_POLEN_CONFIG.provider;

  return {
    ativa: src.ativa !== undefined ? Boolean(src.ativa) : DEFAULT_POLEN_CONFIG.ativa,
    provider,
    imobiliaria: {
      nome: textoLimpo(imobSrc.nome, textoLimpo(fb.nome || fb.nomeImobiliaria || fb.nomeOficina)),
      cidade: textoLimpo(imobSrc.cidade, textoLimpo(fb.cidade)),
      endereco: textoLimpo(imobSrc.endereco, textoLimpo(fb.endereco)),
      cnpj: textoLimpo(imobSrc.cnpj, textoLimpo(fb.cnpj)),
      site: limparUrlMarkdown(imobSrc.site || fb.site || ''),
      whatsappTransbordo: String(imobSrc.whatsappTransbordo || fb.whatsapp || fb.telefone || '').replace(/\D/g, ''),
      whatsappSecundario: String(imobSrc.whatsappSecundario || '').replace(/\D/g, ''),
      horarioHumano: textoLimpo(imobSrc.horarioHumano, DEFAULT_POLEN_CONFIG.imobiliaria.horarioHumano),
      tomDeVoz: textoLimpo(imobSrc.tomDeVoz, DEFAULT_POLEN_CONFIG.imobiliaria.tomDeVoz),
    },
    campanhaAtiva: {
      ativa: Boolean(campSrc.ativa),
      nome: textoLimpo(campSrc.nome),
      construtora: textoLimpo(campSrc.construtora),
      status: textoLimpo(campSrc.status),
      diferenciais,
      regraPreco: textoLimpo(campSrc.regraPreco),
    },
    recursos: {
      consultarHistoricoCrm:
        recSrc.consultarHistoricoCrm !== undefined
          ? Boolean(recSrc.consultarHistoricoCrm)
          : DEFAULT_POLEN_CONFIG.recursos.consultarHistoricoCrm,
      enriquecimentoGoogle:
        recSrc.enriquecimentoGoogle !== undefined
          ? Boolean(recSrc.enriquecimentoGoogle)
          : DEFAULT_POLEN_CONFIG.recursos.enriquecimentoGoogle,
      transcreverAudioRecebido:
        recSrc.transcreverAudioRecebido !== undefined
          ? Boolean(recSrc.transcreverAudioRecebido)
          : DEFAULT_POLEN_CONFIG.recursos.transcreverAudioRecebido,
      responderComAudio: responderAudio,
    },
  };
}

/** Verifica se o lead informou nome + sobrenome reais (mínimo 2 palavras válidas). */
export function temNomeESobrenome(nomeCompleto) {
  const limpo = String(nomeCompleto ?? '')
    .replace(/[^\p{L}\s'-]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!limpo) return false;
  const partes = limpo.split(' ').filter((p) => p.length >= 2);
  if (partes.length < 2) return false;
  // Evita placeholders genéricos do WhatsApp/CRM
  const juntado = limpo.toLowerCase();
  if (/^(lead|cliente|visitante|sem nome|teste|usuario|usuário)\b/.test(juntado)) return false;
  return true;
}
