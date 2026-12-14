/**
 * src/data/polenPresets.js
 * ============================================================================
 * Schema canônico, normalizadores e presets da arquitetura híbrida da Pólen
 * (Core Geral + Camada Específica por tenant em `oficinas/{oficinaId}`).
 * ============================================================================
 */
import {
  DEFAULT_POLEN_PRESET_ID,
  POLEN_PRESET_PADRAO,
  POLEN_PRESETS_PADRAO,
} from '../config/polenPresets.js';

export {
  DEFAULT_POLEN_PRESET_ID,
  POLEN_PRESET_OPTIONS,
} from '../config/polenPresets.js';

export const OPCOES_RESPONDER_AUDIO = Object.freeze([
  'nunca',
  'quando_receber_audio',
  'sempre',
]);

export const DEFAULT_NOME_ASSISTENTE = 'Pólen';
export const TETO_MCMV_RENDA_BRUTA = 8600;
export const NOME_PLATAFORMA = 'Express Imobi Tech';
export const NOME_IMOBILIARIA_PENDENTE = 'Sua Imobiliária';

export const DEFAULT_POLEN_CONFIG = POLEN_PRESET_PADRAO;

export const HUBNER_OFICINA_ID = 'hubner_imoveis';

export const HUBNER_POLEN_CONFIG = Object.freeze({
  presetId: 'hubner_imoveis',
  nomeEmpresa: 'Hubner Imóveis',
  ativa: true,
  nomeAssistente: DEFAULT_NOME_ASSISTENTE,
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
    id: 'CAMPANHA_VIP',
    ativa: true,
    nome: 'Breve Lançamento Realiza Construtora - Araguari',
    construtora: 'Realiza Construtora',
    status: 'Pré-lançamento (Lista VIP aberta antes da tabela oficial)',
    bairro: 'Região do Bahamas · Araguari/MG',
    descricaoSensorial:
      'Condomínio fechado pensado para o aconchego da família, com portaria segura, ambientes arejados e a praticidade de estar a 2 minutos do Supermercado Bahamas.',
    fotos: [
      'https://images.unsplash.com/photo-1545324418-cc1a3fa10c00?w=700&auto=format&fit=crop&q=80',
      'https://images.unsplash.com/photo-1502672260266-1c1ef2d93688?w=700&auto=format&fit=crop&q=80',
    ],
    linkLocalizacao: 'https://www.google.com/maps/search/?api=1&query=Supermercado+Bahamas+Araguari+MG',
    diferenciais: [
      'Condomínio fechado de apartamentos em Araguari/MG',
      'Localização estratégica: a 2 minutos do Supermercado Bahamas',
      'Enquadrado no programa Minha Casa Minha Vida (para rendas familiares até R$ 8.600) ou financiamento SBPE/direto para faixas superiores',
      'Financiamento facilitado pela Caixa Econômica Federal',
      'Possibilidade de uso de FGTS e composição de renda conforme análise',
    ],
    regraPreco:
      'Ainda não existe tabela oficial liberada. Nunca inventar valores de parcelas, metragem, entrada ou data de entrega. Explicar que quem tem ficha adiantada na Lista VIP da Hubner Imóveis recebe a tabela em primeira mão e prioridade na escolha das unidades.',
  },
  recursos: {
    consultarHistoricoCrm: true,
    enriquecimentoGoogle: true,
    transcreverAudioRecebido: false,
    responderComAudio: 'nunca',
  },
});

export const POLEN_PRESETS = Object.freeze({
  ...POLEN_PRESETS_PADRAO,
  hubner_imoveis: HUBNER_POLEN_CONFIG,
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

/** Retorna o nome white-label da secretária IA configurado no tenant (padrão: "Pólen"). */
export function obterNomeAssistente(polenConfig = null) {
  const bruto =
    polenConfig?.nomeAssistente ??
    polenConfig?.imobiliaria?.nomeAssistente ??
    '';
  const limpo = String(bruto ?? '')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 40);
  return limpo || DEFAULT_NOME_ASSISTENTE;
}

/**
 * Normaliza qualquer objeto parcial `polenConfig` vindo do Firestore ou da UI,
 * garantindo todos os sub-blocos (`imobiliaria`, `campanhaAtiva`, `recursos`).
 */
export function normalizarPolenConfig(bruto = {}, dadosImobiliariaFallback = {}) {
  const src = bruto && typeof bruto === 'object' ? bruto : {};
  const imobSrc = src.imobiliaria && typeof src.imobiliaria === 'object' ? src.imobiliaria : {};
  const campSrc = src.campanhaAtiva && typeof src.campanhaAtiva === 'object' ? src.campanhaAtiva : {};
  const localSrc = src.baseLocalConfirmada && typeof src.baseLocalConfirmada === 'object'
    ? src.baseLocalConfirmada
    : {};
  const recSrc = src.recursos && typeof src.recursos === 'object' ? src.recursos : {};
  const regrasSrc = src.regrasAtendimento && typeof src.regrasAtendimento === 'object'
    ? src.regrasAtendimento
    : {};

  const fb = dadosImobiliariaFallback && typeof dadosImobiliariaFallback === 'object'
    ? dadosImobiliariaFallback
    : {};

  const nomeAssistente = obterNomeAssistente({
    nomeAssistente: src.nomeAssistente ?? imobSrc.nomeAssistente ?? fb.nomeAssistente,
  });

  const diferenciaisBrutos = Array.isArray(campSrc.diferenciais)
    ? campSrc.diferenciais
    : typeof campSrc.diferenciais === 'string'
      ? campSrc.diferenciais.split(/\r?\n/)
      : [];

  const diferenciais = diferenciaisBrutos
    .map((d) => String(d ?? '').trim())
    .filter(Boolean)
    .slice(0, 20);
  const diferenciaisLocais = (Array.isArray(localSrc.diferenciais)
    ? localSrc.diferenciais
    : typeof localSrc.diferenciais === 'string'
      ? localSrc.diferenciais.split(/\r?\n/)
      : [])
    .map((item) => String(item ?? '').trim())
    .filter(Boolean)
    .slice(0, 20);
  const empreendimentosLocais = (Array.isArray(localSrc.empreendimentos)
    ? localSrc.empreendimentos
    : [])
    .slice(0, 20)
    .map((item) => {
      if (typeof item === 'string') return { nome: item.trim() };
      if (!item || typeof item !== 'object') return null;
      return {
        nome: textoLimpo(item.nome || item.titulo, ''),
        bairro: textoLimpo(item.bairro, ''),
        descricaoSensorial: textoLimpo(item.descricaoSensorial, ''),
        linkLocalizacao: limparUrlMarkdown(item.linkLocalizacao || ''),
      };
    })
    .filter((item) => item && item.nome);

  const fotosCampBrutas = Array.isArray(campSrc.fotos)
    ? campSrc.fotos
    : typeof campSrc.fotos === 'string'
      ? campSrc.fotos.split(/\r?\n/)
      : [];
  const ehCampanhaRealizaHubner =
    /realiza/i.test(String(campSrc.nome || campSrc.construtora || '')) ||
    /bahamas/i.test(diferenciais.join(' '));
  const fotosCampanha = fotosCampBrutas
    .map((u) => limparUrlMarkdown(u))
    .filter((u) => /^https?:\/\//i.test(u))
    .slice(0, 4);

  const fotosFinaisCampanha =
    fotosCampanha.length > 0
      ? fotosCampanha
      : ehCampanhaRealizaHubner
        ? [...HUBNER_POLEN_CONFIG.campanhaAtiva.fotos]
        : [];

  const bairroCampanha = textoLimpo(
    campSrc.bairro,
    ehCampanhaRealizaHubner ? HUBNER_POLEN_CONFIG.campanhaAtiva.bairro : '',
  );
  const descricaoSensorialCampanha = textoLimpo(
    campSrc.descricaoSensorial,
    ehCampanhaRealizaHubner ? HUBNER_POLEN_CONFIG.campanhaAtiva.descricaoSensorial : '',
  );
  const linkLocalizacaoCampanha = limparUrlMarkdown(
    campSrc.linkLocalizacao ||
      (ehCampanhaRealizaHubner ? HUBNER_POLEN_CONFIG.campanhaAtiva.linkLocalizacao : ''),
  );

  const responderAudio = OPCOES_RESPONDER_AUDIO.includes(recSrc.responderComAudio)
    ? recSrc.responderComAudio
    : 'nunca';

  const providerBruto = String(src.provider || '').trim().toLowerCase();
  const provider = ['deepseek', 'gemini', 'groq', 'zhipu', 'siliconflow'].includes(providerBruto)
    ? providerBruto
    : DEFAULT_POLEN_CONFIG.provider;

  return {
    presetId: Object.hasOwn(POLEN_PRESETS, String(src.presetId || ''))
      ? String(src.presetId)
      : DEFAULT_POLEN_PRESET_ID,
    ativa: src.ativa !== undefined ? Boolean(src.ativa) : DEFAULT_POLEN_CONFIG.ativa,
    nomeAssistente,
    provider,
    nomeEmpresa: textoLimpo(
      src.nomeEmpresa,
      textoLimpo(imobSrc.nome, textoLimpo(fb.nomeEmpresa || fb.nome || fb.nomeImobiliaria || fb.nomeOficina, NOME_PLATAFORMA)),
    ),
    imobiliaria: {
      nome: textoLimpo(imobSrc.nome, textoLimpo(fb.nome || fb.nomeImobiliaria || fb.nomeOficina, NOME_PLATAFORMA)),
      cidade: textoLimpo(imobSrc.cidade, textoLimpo(fb.cidade)),
      endereco: textoLimpo(imobSrc.endereco, textoLimpo(fb.endereco)),
      cnpj: textoLimpo(imobSrc.cnpj, textoLimpo(fb.cnpj)),
      site: limparUrlMarkdown(imobSrc.site || fb.site || ''),
      whatsappTransbordo: String(imobSrc.whatsappTransbordo || fb.whatsapp || fb.telefone || '').replace(/\D/g, ''),
      whatsappSecundario: String(imobSrc.whatsappSecundario || '').replace(/\D/g, ''),
      horarioHumano: textoLimpo(imobSrc.horarioHumano, DEFAULT_POLEN_CONFIG.imobiliaria.horarioHumano),
      tomDeVoz: textoLimpo(imobSrc.tomDeVoz, DEFAULT_POLEN_CONFIG.imobiliaria.tomDeVoz),
    },
    baseLocalConfirmada: {
      ativa: Boolean(localSrc.ativa),
      cidade: textoLimpo(localSrc.cidade),
      regiao: textoLimpo(localSrc.regiao),
      empreendimentos: empreendimentosLocais,
      diferenciais: diferenciaisLocais,
    },
    campanhaAtiva: {
      id: textoLimpo(campSrc.id, 'CAMPANHA_VIP'),
      ativa: Boolean(campSrc.ativa),
      nome: textoLimpo(campSrc.nome),
      construtora: textoLimpo(campSrc.construtora),
      status: textoLimpo(campSrc.status),
      bairro: bairroCampanha,
      descricaoSensorial: descricaoSensorialCampanha,
      fotos: fotosFinaisCampanha,
      linkLocalizacao: linkLocalizacaoCampanha,
      diferenciais,
      regraPreco: textoLimpo(campSrc.regraPreco),
    },
    regrasAtendimento: {
      ...DEFAULT_POLEN_CONFIG.regrasAtendimento,
      ...Object.fromEntries(
        Object.entries(regrasSrc).filter(([chave]) =>
          Object.hasOwn(DEFAULT_POLEN_CONFIG.regrasAtendimento, chave),
        ),
      ),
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

const CONECTORES_NOME = new Set(['da', 'de', 'do', 'das', 'dos', 'e']);

const PALAVRAS_BLOQUEADAS_NOME = new Set([
  // Saudações, confirmações e interjeições
  'oi', 'ola', 'opa', 'epa', 'alo', 'bom', 'boa', 'dia', 'tarde', 'noite',
  'madrugada', 'tudo', 'bem', 'joia', 'beleza', 'blz', 'ok', 'sim', 'nao',
  'claro', 'certo', 'perfeito', 'otimo', 'obrigado', 'obrigada', 'valeu',
  'agradeco', 'por', 'favor', 'pfv', ' gentileza',
  // Pronomes, artigos, advérbios e preposições comuns em frases
  'eu', 'tu', 'ele', 'ela', 'nos', 'vos', 'eles', 'elas', 'voce', 'voces',
  'vc', 'vcs', 'meu', 'minha', 'meus', 'minhas', 'me', 'te', 'se', 'lhe',
  'um', 'uma', 'uns', 'umas', 'isso', 'isto', 'esse', 'essa', 'este', 'esta',
  'aquele', 'aquela', 'quem', 'qual', 'quais', 'como', 'onde', 'quando',
  'quanto', 'quanta', 'porque', 'pra', 'pro', 'para', 'com', 'sem', 'mais',
  'menos', 'muito', 'muita', 'pouco', 'nada', 'algo', 'alguem', 'aqui', 'ali',
  'la', 'ja', 'ainda', 'tambem', 'tbm', 'so', 'apenas', 'sobre', 'perto',
  'proximo', 'ate', 'entre', 'hoje', 'agora', 'amanha', 'ontem',
  // Verbos frequentes e flexões curtas
  'ser', 'estar', 'sou', 'estou', 'falo', 'chamo', 'tenho', 'tem', 'ter',
  'quero', 'queri', 'queria', 'quer', 'posso', 'pode', 'poderia', 'vou', 'vai',
  'ir', 'ver', 'vi', 'saber', 'sei', 'fazer', 'fez', 'dar', 'deu', 'moro',
  'mora', 'trabalho', 'trabalha', 'ganho', 'ganha',
  // Termos imobiliários, financeiros e da campanha
  'imovel', 'imoveis', 'apartamento', 'apartamentos', 'apto', 'apt', 'ape',
  'casa', 'casas', 'sobrado', 'terreno', 'terrenos', 'lote', 'lotes', 'quadra',
  'condominio', 'fechado', 'chacara', 'fazenda', 'sitio', 'rural', 'urbano',
  'kitnet', 'studio', 'cobertura', 'sala', 'loja', 'galpao', 'comercial',
  'residencial', 'planta', 'tabela', 'lancamento', 'pre', 'breve', 'lista',
  'vip', 'prioridade', 'vaga', 'unidade', 'unidades', 'quarto', 'quartos',
  'suite', 'garagem', 'bairro', 'centro', 'cidade', 'regiao', 'rua', 'avenida',
  'araguari', 'uberlandia', 'bahamas', 'supermercado', 'realiza', 'construtora',
  'hubner', 'polen', 'sofia', 'corretor', 'corretora', 'imobiliaria', 'equipe',
  'plantao', 'visita', 'agendar', 'proposta', 'compra', 'comprar', 'venda',
  'vender', 'locacao', 'aluguel', 'alugar', 'morar', 'moradia', 'investir',
  'investimento', 'valor', 'valores', 'preco', 'precos', 'condicao', 'condicoes',
  'parcela', 'parcelas', 'entrada', 'juros', 'taxa', 'financiamento', 'financiar',
  'simulacao', 'simular', 'mcmv', 'minha', 'vida', 'caixa', 'economica',
  'subsidio', 'fgts', 'renda', 'familiar', 'bruta', 'salario', 'mil', 'reais',
  'anuncio', 'instagram', 'facebook', 'google', 'site', 'link', 'whatsapp',
  'zap', 'audio', 'mensagem', 'lead', 'cliente', 'visitante', 'teste', 'usuario',
]);

const RADICAIS_VERBOS_OU_TERMOS_BLOQUEADOS = /^(quer|gost|procur|busc|precis|saber|conhec|compr|alug|financ|simul|visit|inform|orcament|parcel|apartament|imove|terren|condomin|lancament|anunci|atendiment|corretor)/i;

function semAcentoMinusculo(str) {
  return String(str ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

/**
 * Verifica com rigor se `nomeCompleto` contém explicitamente um nome próprio +
 * sobrenome reais (mínimo 2 substantivos válidos, bloqueando saudações, verbos,
 * erros de digitação como "eu queri" e termos imobiliários).
 */
export function temNomeESobrenome(nomeCompleto) {
  const bruto = String(nomeCompleto ?? '').trim();
  if (!bruto || bruto.length < 5 || bruto.length > 90) return false;
  // Rejeita dígitos, pontuação de frase (?, !, :, /, @, $) ou emojis
  if (/[\d?!:;/@$%*+=<>[\]{}|\\]/.test(bruto)) return false;
  if (!/^[\p{L}\s.'-]+$/u.test(bruto)) return false;

  const tokens = bruto
    .replace(/\./g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .split(' ')
    .filter(Boolean);

  if (tokens.length < 2 || tokens.length > 6) return false;

  const substantivos = [];
  for (const tk of tokens) {
    const norm = semAcentoMinusculo(tk).replace(/^['-]+|['-]+$/g, '');
    if (!norm) return false;

    if (CONECTORES_NOME.has(norm)) {
      continue;
    }

    if (norm.length < 2) return false;
    if (PALAVRAS_BLOQUEADAS_NOME.has(norm)) return false;
    if (RADICAIS_VERBOS_OU_TERMOS_BLOQUEADOS.test(norm)) return false;

    substantivos.push(norm);
  }

  // Exige pelo menos 2 nomes próprios reais (nome + sobrenome) e pelo menos um com >= 3 letras
  if (substantivos.length < 2) return false;
  if (!substantivos.some((s) => s.length >= 3)) return false;
  // Evita palavra repetida tipo "Oi Oi" / "Teste Teste"
  if (new Set(substantivos).size < 2) return false;

  return true;
}

export { temNomeESobrenome as ehNomeCompletoValido };
