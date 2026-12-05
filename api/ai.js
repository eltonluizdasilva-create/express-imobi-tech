/**
 * api/ai.js — proxy serverless das APIs de IA
 * ============================================================================
 * O navegador nunca vê chave de provedor. Ele chama POST /api/ai e esta função
 * fala com DeepSeek, Groq, Gemini, Zhipu e SiliconFlow usando `process.env.*`.
 *
 * CONTRATO
 *   POST /api/ai  { provider, prompt?, messages?, systemPrompt?, temperature?,
 *                   maxTokens?, model?, images?, arquivos? }
 *                   -> 200 { text, provider, model, gatilho?, avisos? }
 *   Authorization: Bearer <Firebase ID token>           (obrigatorio por padrao)
 *
 *   O texto devolvido em `text` JA VEM SEM o bloco `[GATILHO_HERMES: {...}]`.
 *   Quando o agente escreveu esse bloco, o objeto parseado volta em `gatilho`
 *   ({ acao, motivo }) e NAO vai para o cliente. Ver api/_gatilho.js.
 *
 *   images:   array de data URLs (image/*;base64,...), ate 3.
 *   arquivos: array de data URLs OU { mimeType, data } aceitando imagem,
 *             audio (mp3/wav/ogg/opus/flac/aac/aiff/webm) e application/pdf.
 *             Somente o provedor `gemini` recebe o conteudo; nos outros o
 *             arquivo e descartado com `aviso` (nunca erro silencioso).
 *   GET  /api/ai?provider=deepseek          -> diagnostico (tambem exige auth;
 *                                              gasta 1 chamada minima)
 *
 * LIMITES (validados antes de qualquer token gasto)
 *   - 40 mensagens, 20.000 caracteres por mensagem;
 *   - 40.000 caracteres no TOTAL da requisicao (413 `payload_grande`);
 *   - maxTokens padrão 800, teto 4096;
 *   - 30 requisicoes por janela de 60 s, por uid autenticado (ou IP).
 *
 * AUTENTICACAO
 *   `AI_REQUIRE_AUTH=false` desliga a exigencia (apenas para harness local).
 *   O padrao e exigir, igual a api/places.js.

 *
 * ERROS (sempre com o motivo real, não mascarado)
 *   { error, provider, status, model, detail, hint, tentativas }
 *
 * VARIÁVEIS (Vercel → Settings → Environment Variables, sem prefixo VITE_)
 *   DEEPSEEK_API_KEY, GROQ_API_KEY, GEMINI_API_KEY, ZHIPU_API_KEY,
 *   SILICONFLOW_API_KEY
 * ============================================================================
 */

import { verificarIdToken } from './_authToken.js';
import { separarGatilho } from './_gatilho.js';

const PROVEDORES = {
  deepseek: {
    tipo: 'openai',
    url: 'https://api.deepseek.com/chat/completions',
    env: 'DEEPSEEK_API_KEY',
    // Estritamente deepseek-chat (rápido) na cadeia automática para caber nos 10s da Vercel Hobby
    cadeia: ['deepseek-chat'],
  },
  groq: {
    tipo: 'openai',
    url: 'https://api.groq.com/openai/v1/chat/completions',
    env: 'GROQ_API_KEY',
    // A Groq aposentou a familia llama-3.x/llama-4: a chave do projeto so tem
    // acesso a estes. Confirmado em GET /openai/v1/models (nov/2026).
    cadeia: ['openai/gpt-oss-120b', 'openai/gpt-oss-20b', 'qwen/qwen3.8-27b'],
  },
  gemini: {
    tipo: 'gemini',
    env: 'GEMINI_API_KEY',
    // Verificado em GET /v1beta/models + chamada real (nov/2026):
    //   3.5-flash-lite e 3.1-flash-lite  -> 200
    //   3.8-flash / 3.5-flash / 3.6-flash -> 503 "high demand" (capacidade)
    //   2.0-flash-lite (desligado 01/06/2026) e 2.5-flash-lite (fechado para
    //   novas contas) -> 404
    // Ordem: primeiro os que respondem, o modelo melhor por último.
    cadeia: ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite', 'gemini-3.8-flash'],
  },
  zhipu: {
    tipo: 'openai',
    url: 'https://open.bigmodel.cn/api/paas/v4/chat/completions',
    env: 'ZHIPU_API_KEY',
    cadeia: ['glm-4-flash', 'glm-4.5-flash', 'glm-4-plus'],
  },
  siliconflow: {
    tipo: 'openai',
    url: 'https://api.siliconflow.cn/v1/chat/completions',
    env: 'SILICONFLOW_API_KEY',
    cadeia: ['Qwen/Qwen2.5-7B-Instruct', 'Qwen/Qwen2.5-72B-Instruct', 'deepseek-ai/DeepSeek-V3'],
  },
};

const LIMITE_PROMPT = 20000;
const LIMITE_MENSAGENS = 40;
const LIMITE_TOTAL_CARACTERES = 40000;
const MAX_TOKENS_PADRAO = 800;
const MAX_TOKENS_TETO = 4096;
// Limite rígido Vercel Hobby = 10s: 6000ms primário + 3000ms fallback Gemini = 9s (<10s)
const TIMEOUT_PRIMARIO_MS = 6000;
const TIMEOUT_FALLBACK_MS = 3000;
const TIMEOUT_MS = 6000;
const MAX_TENTATIVAS = 3;

/** Igual a api/places.js: exigir token e o padrao; `false` so em harness. */
const EXIGIR_AUTH = String(process.env.AI_REQUIRE_AUTH ?? 'true') !== 'false';

/* ---------------------------- rate limit best-effort --------------------- */
const janelas = new Map();
const JANELA_MS = 60000;
const MAX_POR_JANELA = 30;

function excedeuLimite(ip) {
  const agora = Date.now();
  const janela = janelas.get(ip);
  if (!janela || agora - janela.inicio > JANELA_MS) {
    janelas.set(ip, { inicio: agora, total: 1 });
    return false;
  }
  janela.total += 1;
  return janela.total > MAX_POR_JANELA;
}

/* --------------------------------- helpers ------------------------------- */

/** Limpa a env: espaço, quebras de linha, aspas e prefixo "Bearer " colados. */
function lerChave(nomeEnv) {
  const bruto = process.env[nomeEnv];
  if (!bruto) return { presente: false, valor: '' };
  let valor = String(bruto).trim();
  if (/^bearer\s+/i.test(valor)) valor = valor.replace(/^bearer\s+/i, '');
  valor = valor.replace(/^["']|["']$/g, '').trim();
  return { presente: valor.length > 0, valor };
}

const LIMITE_ARQUIVOS = 3;
const MAX_BASE64_POR_ARQUIVO = 3 * 1024 * 1024; // ~3 MB de base64 (~2,2 MB do arquivo)
const MAX_BASE64_TOTAL = 8 * 1024 * 1024;

const MIME_IMAGEM = /^image\/(jpeg|jpg|png|webp|gif|heic|heif)$/i;
const MIME_AUDIO = /^audio\/(mpeg|mp3|wav|x-wav|ogg|opus|flac|aac|aiff|webm)$/i;
const MIME_PDF = /^application\/pdf$/i;

const RE_DATA_URL = /^data:([a-zA-Z0-9.+-]+\/[a-zA-Z0-9.+-]+);base64,([A-Za-z0-9+/=\s]+)$/;

function tipoDeMidia(mimeType) {
  if (MIME_IMAGEM.test(mimeType)) return 'imagem';
  if (MIME_AUDIO.test(mimeType)) return 'audio';
  if (MIME_PDF.test(mimeType)) return 'pdf';
  return null;
}

/** Aceita "data:mime;base64,..." ou { mimeType, data }. */
function lerArquivo(item) {
  if (typeof item === 'string') {
    const casou = item.trim().match(RE_DATA_URL);
    if (!casou) return null;
    return { mimeType: casou[1].toLowerCase(), data: casou[2].replace(/\s+/g, '') };
  }
  if (!item || typeof item !== 'object') return null;

  let mimeType = String(item.mimeType || item.mime_type || item.type || '').toLowerCase();
  let data = String(item.data || item.base64 || '').trim();

  const casou = data.match(RE_DATA_URL);
  if (casou) {
    if (!mimeType) mimeType = casou[1].toLowerCase();
    data = casou[2].replace(/\s+/g, '');
  }

  if (!mimeType || !data) return null;
  return { mimeType, data };
}

/**
 * Normaliza `images` + `arquivos` (e sinônimos) em [{ mimeType, data, tipo }].
 * Entradas inválidas/grandes são descartadas e a razão volta em `aviso`.
 */
function normalizarArquivos(brutos) {
  const lista = (Array.isArray(brutos) ? brutos : []).flatMap((b) => (Array.isArray(b) ? b : [b]));
  const arquivos = [];
  const avisos = [];
  let totalBase64 = 0;
  let invalidos = 0;
  let grandes = 0;
  let tipoInvalido = 0;

  for (const bruto of lista) {
    if (arquivos.length >= LIMITE_ARQUIVOS) {
      avisos.push(`Máximo de ${LIMITE_ARQUIVOS} arquivos por requisição — os excedentes foram ignorados.`);
      break;
    }
    const lido = lerArquivo(bruto);
    if (!lido) { invalidos += 1; continue; }

    const tipo = tipoDeMidia(lido.mimeType);
    if (!tipo) { tipoInvalido += 1; continue; }
    if (lido.data.length > MAX_BASE64_POR_ARQUIVO) { grandes += 1; continue; }
    if (totalBase64 + lido.data.length > MAX_BASE64_TOTAL) {
      avisos.push('Limite total de anexos (8 MB) atingido — arquivos seguintes ignorados.');
      break;
    }

    totalBase64 += lido.data.length;
    arquivos.push({ mimeType: lido.mimeType, data: lido.data, tipo });
  }

  if (invalidos) avisos.push(`${invalidos} anexo(s) sem data URL base64 válida foram ignorados.`);
  if (grandes) avisos.push(`${grandes} anexo(s) acima de 3 MB (base64) foram ignorados.`);
  if (tipoInvalido) {
    avisos.push(`${tipoInvalido} anexo(s) de tipo não suportado (aceitos: imagem, áudio e PDF).`);
  }

  return { arquivos, avisos };
}

/**
 * Retorna o período do dia ('Bom dia', 'Boa tarde' ou 'Boa noite')
 * com base no horário oficial de Brasília (America/Sao_Paulo) e hourCycle h23.
 */
export function getPeriodoDiaBrasilia(data = new Date()) {
  const d = data instanceof Date && !Number.isNaN(data.getTime()) ? data : new Date();
  const horaStr = new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    hour: 'numeric',
    hourCycle: 'h23',
  }).format(d);

  const horaBr = parseInt(horaStr, 10);

  if (horaBr >= 5 && horaBr < 12) return 'Bom dia';
  if (horaBr >= 12 && horaBr < 18) return 'Boa tarde';
  return 'Boa noite';
}

function normalizarMensagens(corpo) {
  const lista = [];
  const periodo = corpo.periodoDia || getPeriodoDiaBrasilia();
  const aplicarPeriodo = (texto) => (typeof texto === 'string' ? texto.replaceAll('{{periodo_dia}}', periodo) : texto);

  if (typeof corpo.systemPrompt === 'string' && corpo.systemPrompt.trim()) {
    lista.push({ role: 'system', content: aplicarPeriodo(corpo.systemPrompt).slice(0, LIMITE_PROMPT) });
  }

  if (Array.isArray(corpo.messages)) {
    corpo.messages.slice(0, LIMITE_MENSAGENS).forEach((m) => {
      if (!m || typeof m.content !== 'string') return;
      const role = ['system', 'assistant', 'user'].includes(m.role) ? m.role : 'user';
      lista.push({ role, content: aplicarPeriodo(m.content).slice(0, LIMITE_PROMPT) });
    });
  }

  if (typeof corpo.prompt === 'string' && corpo.prompt.trim()) {
    lista.push({ role: 'user', content: aplicarPeriodo(corpo.prompt).slice(0, LIMITE_PROMPT) });
  }

  return lista;
}

/**
 * Tamanho REAL da entrada, antes de qualquer corte por mensagem:
 * uma mensagem de 41k precisa virar 413, não ser truncada em silêncio.
 */
function medirEntrada(corpo) {
  let total = 0;
  if (typeof corpo.systemPrompt === 'string') total += corpo.systemPrompt.length;
  if (typeof corpo.prompt === 'string') total += corpo.prompt.length;
  if (Array.isArray(corpo.messages)) {
    for (const mensagem of corpo.messages) {
      if (mensagem && typeof mensagem.content === 'string') total += mensagem.content.length;
    }
  }
  return total;
}

function montarRequisicao(nome, provedor, modelo, mensagens, temperatura, maxTokens, chave, arquivos = []) {
  if (provedor.tipo === 'gemini') {
    const sistema = mensagens.filter((m) => m.role === 'system').map((m) => m.content).join('\n');
    const conversa = mensagens
      .filter((m) => m.role !== 'system')
      .map((m) => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.content }] }));

    // Multimodal: imagem, áudio e PDF entram no ÚLTIMO turno do usuário, no
    // formato inline_data do Gemini (v1beta aceita inline_data e inlineData).
    if (arquivos.length) {
      let alvo = -1;
      for (let i = conversa.length - 1; i >= 0; i -= 1) {
        if (conversa[i].role === 'user') { alvo = i; break; }
      }
      // Gemini exige ao menos um turno `user`: sem texto do usuário, cria um
      // turno neutro só para carregar o anexo (o systemInstruction manda no resto).
      if (alvo < 0) {
        conversa.push({ role: 'user', parts: [{ text: 'Segue o anexo.' }] });
        alvo = conversa.length - 1;
      }
      for (const arquivo of arquivos) {
        conversa[alvo].parts.push({
          inline_data: { mime_type: arquivo.mimeType, data: arquivo.data },
        });
      }
    }

    const corpo = {
      contents: conversa,
      generationConfig: {
        temperature: temperatura,
        ...(maxTokens ? { maxOutputTokens: maxTokens } : {}),
      },
      ...(sistema ? { systemInstruction: { parts: [{ text: sistema }] } } : {}),
    };

    return {
      url: `https://generativelanguage.googleapis.com/v1beta/models/${modelo}:generateContent`,
      init: {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': chave },
        body: JSON.stringify(corpo),
      },
    };
  }

  const corpo = {
    model: modelo,
    messages: mensagens,
    temperature: temperatura,
    ...(maxTokens ? { max_tokens: maxTokens } : {}),
  };

  return {
    url: provedor.url,
    init: {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${chave}`,
      },
      body: JSON.stringify(corpo),
    },
  };
}

function extrairTexto(tipo, bruto) {
  let dados;
  try {
    dados = JSON.parse(bruto);
  } catch {
    return '';
  }

  if (tipo === 'gemini') {
    const partes = dados?.candidates?.[0]?.content?.parts;
    if (Array.isArray(partes)) return partes.map((p) => p?.text || '').join('').trim();
    return '';
  }

  return (dados?.choices?.[0]?.message?.content || '').trim();
}

/** Extrai a mensagem real do provedor (OpenAI-style e Gemini-style). */
function mensagemDoProvedor(bruto) {
  try {
    const d = JSON.parse(bruto);
    return (
      d?.error?.message ||
      (Array.isArray(d) ? d[0]?.error?.message : null) ||
      d?.message ||
      JSON.stringify(d).slice(0, 300)
    );
  } catch {
    return String(bruto || '').slice(0, 300);
  }
}

function dicaPara(status, mensagem) {
  const m = String(mensagem || '').toLowerCase();
  if (status === 401) return 'Chave inválida, revogada ou com espaço/aspas na Vercel. Confira e rotacione.';
  if (status === 402) return 'Sem saldo/crédito no provedor. Recarregue a conta.';
  if (status === 403) return 'Chave sem permissão para este modelo ou região.';
  if (status === 429) return 'Cota/limite de requisições atingido. Tente mais tarde.';
  if (status === 404 || /not found|not_found|does not exist|unsupported model|invalid model/.test(m)) {
    return 'Modelo inexistente ou descontinuado para esta chave — ajuste a allowlist em api/ai.js.';
  }
  if (status >= 500) return 'Instabilidade do provedor.';
  if (/quota|billing|exceeded/.test(m)) return 'Cota ou faturamento do provedor.';
  return null;
}

function safeJson(texto) {
  try {
    return JSON.parse(texto);
  } catch {
    return null;
  }
}

function ipDaRequisicao(req) {
  return (
    (req.headers['x-forwarded-for'] || '').toString().split(',')[0].trim() ||
    req.socket?.remoteAddress ||
    'desconhecido'
  );
}

/* ------------------------------ diagnóstico ------------------------------ */

async function diagnostico(req, res) {
  const nome = String(req.query?.provider || '').toLowerCase();
  const provedor = PROVEDORES[nome];

  if (!provedor) {
    return res.status(400).json({
      error: 'Informe ?provider=',
      suportados: Object.keys(PROVEDORES),
      variaveis: Object.values(PROVEDORES).map((p) => p.env),
    });
  }

  const chave = lerChave(provedor.env);
  const base = {
    provider: nome,
    variavel: provedor.env,
    configurada: chave.presente,
    tamanhoDaChave: chave.valor.length,
    prefixo: chave.valor ? `${chave.valor.slice(0, 4)}…` : null,
    modelos: provedor.cadeia,
  };

  if (!chave.presente) {
    return res.status(503).json({
      ...base,
      error: `Variável ${provedor.env} ausente no runtime`,
      hint: 'Cadastre na Vercel (Production + Preview) e faça redeploy sem cache.',
    });
  }

  // Chama o primeiro modelo da cadeia com 1 token, só para ver o status real.
  const modelo = provedor.cadeia[0];
  const controle = new AbortController();
  const timer = setTimeout(() => controle.abort(), TIMEOUT_MS);
  try {
    const { url, init } = montarRequisicao(nome, provedor, modelo, [{ role: 'user', content: 'ping' }], 0, 8, chave.valor);
    const r = await fetch(url, { ...init, signal: controle.signal });
    const bruto = await r.text();
    const mensagem = mensagemDoProvedor(bruto);
    return res.status(r.ok ? 200 : 502).json({
      ...base,
      modeloTestado: modelo,
      status: r.status,
      ok: r.ok,
      mensagem,
      hint: r.ok ? null : dicaPara(r.status, mensagem),
      detail: bruto.slice(0, 800),
    });
  } catch (erro) {
    return res.status(504).json({ ...base, error: 'Tempo esgotado/erro de rede', detail: String(erro?.message || erro) });
  } finally {
    clearTimeout(timer);
  }
}

/* -------------------------------- auth ---------------------------------- */

/**
 * Exige Firebase ID token (padrão de api/places.js). `AI_REQUIRE_AUTH=false`
 * existe só para harness local — produção roda com a exigência ligada.
 * @returns {Promise<{ok: true, uid: string|null} | {ok: false}>}
 */
async function autorizar(req, res) {
  if (!EXIGIR_AUTH) return { ok: true, uid: null };

  const bruto = req.headers?.authorization || req.headers?.Authorization || '';
  let resultado;
  try {
    resultado = await verificarIdToken(bruto);
  } catch (erro) {
    resultado = { ok: false, motivo: String(erro?.message || erro).slice(0, 160) };
  }

  if (!resultado.ok) {
    res.status(401).json({
      error: 'Não autorizado',
      codigo: 'nao_autorizado',
      motivo: resultado.motivo,
      hint: 'Envie Authorization: Bearer <ID token do Firebase Auth>.',
    });
    return { ok: false };
  }
  return { ok: true, uid: resultado.uid };
}

/* --------------------------------- handler ------------------------------- */

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');

  const sessao = await autorizar(req, res);
  if (!sessao.ok) return;

  if (req.method === 'GET') return diagnostico(req, res);

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'GET, POST');
    return res.status(405).json({ error: 'Use POST (ou GET ?provider= para diagnóstico)' });
  }

  const ip = ipDaRequisicao(req);
  if (excedeuLimite(sessao.uid || ip)) {
    return res.status(429).json({ error: 'Muitas requisições. Tente em instantes.' });
  }

  const corpo = typeof req.body === 'string' ? safeJson(req.body) : req.body || {};
  if (!corpo || typeof corpo !== 'object') {
    return res.status(400).json({ error: 'Corpo inválido' });
  }

  const nomePrimario = String(corpo.provider || 'gemini').toLowerCase();
  const provedorPrimario = PROVEDORES[nomePrimario];
  if (!provedorPrimario) {
    return res.status(400).json({ error: 'Provedor não suportado', suportados: Object.keys(PROVEDORES) });
  }

  const nomeFallback = corpo.fallbackProvider
    ? String(corpo.fallbackProvider).toLowerCase()
    : '';
  const provedorFallback =
    nomeFallback && nomeFallback !== nomePrimario && PROVEDORES[nomeFallback]
      ? PROVEDORES[nomeFallback]
      : null;

  const chavePrimaria = lerChave(provedorPrimario.env);
  const chaveFallback = provedorFallback ? lerChave(provedorFallback.env) : { presente: false, valor: '' };

  if (!chavePrimaria.presente && !chaveFallback.presente) {
    return res.status(503).json({
      error: `Provedor '${nomePrimario}' não configurado no servidor`,
      variavel: provedorPrimario.env,
      hint: 'Cadastre a variável na Vercel e faça redeploy sem cache.',
    });
  }

  const mensagens = normalizarMensagens(corpo);
  if (mensagens.length === 0) {
    return res.status(400).json({ error: 'Envie prompt ou messages' });
  }

  const totalCaracteres = medirEntrada(corpo);
  if (totalCaracteres > LIMITE_TOTAL_CARACTERES) {
    return res.status(413).json({
      error: 'Requisição grande demais',
      codigo: 'payload_grande',
      totalCaracteres,
      limite: LIMITE_TOTAL_CARACTERES,
      hint: 'Corte o histórico ou o catálogo antes de chamar /api/ai.',
    });
  }

  const { arquivos, avisos: avisosArquivos } = normalizarArquivos([
    corpo.images,
    corpo.arquivos,
    corpo.midias,
    corpo.media,
  ]);

  const temperatura = Number.isFinite(corpo.temperature)
    ? Math.min(Math.max(corpo.temperature, 0), 2)
    : 0.7;

  // Padrão seguro: sem maxTokens o provedor pode devolver respostas longas e caras.
  const maxTokens = Number.isFinite(corpo.maxTokens)
    ? Math.min(Math.max(Math.trunc(corpo.maxTokens), 1), MAX_TOKENS_TETO)
    : MAX_TOKENS_PADRAO;

  // Monta fila de provedores: primário (se tiver chave) + fallback opcional (se tiver chave).
  // Na Vercel Hobby (limite rígido de 10s): primário tem 1 tentativa rápida (6000ms) quando há
  // fallback configurado, e o fallback Gemini Flash tem 3000ms (total máximo <= 9s).
  const temFallbackAtivo = Boolean(provedorFallback && chaveFallback.presente);
  const filaProvedores = [];
  if (chavePrimaria.presente) {
    const pedido = typeof corpo.model === 'string' ? corpo.model : '';
    const inicio = pedido && provedorPrimario.cadeia.includes(pedido)
      ? provedorPrimario.cadeia.indexOf(pedido)
      : 0;
    const limiteCandidatosPrimario = temFallbackAtivo ? 1 : MAX_TENTATIVAS;
    filaProvedores.push({
      nome: nomePrimario,
      provedor: provedorPrimario,
      chave: chavePrimaria.valor,
      candidatos: provedorPrimario.cadeia.slice(inicio, inicio + limiteCandidatosPrimario),
      ehFallback: false,
      timeoutMs: Number.isFinite(corpo.timeoutPrimarioMs) ? corpo.timeoutPrimarioMs : TIMEOUT_PRIMARIO_MS,
      maxTokensEfetivo:
        nomePrimario === 'deepseek' && temFallbackAtivo
          ? Math.min(maxTokens, 380)
          : maxTokens,
    });
  }
  if (temFallbackAtivo) {
    filaProvedores.push({
      nome: nomeFallback,
      provedor: provedorFallback,
      chave: chaveFallback.valor,
      // 1 disparo rápido no Gemini Flash (gemini-3.5-flash-lite) para fechar dentro da janela de 3000ms
      candidatos: provedorFallback.cadeia.slice(0, 1),
      ehFallback: true,
      timeoutMs: Number.isFinite(corpo.timeoutFallbackMs) ? corpo.timeoutFallbackMs : TIMEOUT_FALLBACK_MS,
      maxTokensEfetivo: Math.min(maxTokens, 450),
    });
  }

  let ultimo = null;
  const todasTentativas = [];

  for (const etapa of filaProvedores) {
    const avisos = [...avisosArquivos];
    const arquivosEnviaveis = etapa.provedor.tipo === 'gemini' ? arquivos : [];
    if (arquivos.length && etapa.provedor.tipo !== 'gemini') {
      avisos.push(`Provedor ${etapa.nome} não aceita imagem/áudio/PDF nesta API — use gemini para análise de mídia.`);
    }
    if (etapa.ehFallback) {
      avisos.push(`Fallback rápido acionado (${nomePrimario} -> ${etapa.nome}).`);
    }

    for (const modelo of etapa.candidatos) {
      todasTentativas.push(`${etapa.nome}:${modelo}`);
      const controle = new AbortController();
      const timer = setTimeout(() => controle.abort(), etapa.timeoutMs);
      try {
        const { url, init } = montarRequisicao(
          etapa.nome, etapa.provedor, modelo, mensagens, temperatura, etapa.maxTokensEfetivo, etapa.chave,
          arquivosEnviaveis,
        );
        const resposta = await fetch(url, { ...init, signal: controle.signal });
        const bruto = await resposta.text();

        if (resposta.ok) {
          const textoCru = extrairTexto(etapa.provedor.tipo, bruto);
          if (!textoCru) {
            ultimo = { nome: etapa.nome, status: 502, modelo, mensagem: 'Resposta sem texto', bruto };
            continue;
          }
          const { texto, gatilho, polenMeta } = separarGatilho(textoCru);
          return res.status(200).json({
            text: texto,
            provider: etapa.nome,
            model: modelo,
            ...(etapa.ehFallback ? { fallbackUsado: true } : {}),
            ...(gatilho ? { gatilho } : {}),
            ...(polenMeta ? { polenMeta } : {}),
            ...(arquivosEnviaveis.length ? { arquivosEnviados: arquivosEnviaveis.length } : {}),
            ...(avisos.length ? { avisos } : {}),
          });
        }

        const mensagem = mensagemDoProvedor(bruto);
        ultimo = { nome: etapa.nome, status: resposta.status, modelo, mensagem, bruto };

        // Se existe fallback de outro provedor (ex.: Gemini Flash), pula imediatamente sem gastar mais segundos
        if (temFallbackAtivo && !etapa.ehFallback) break;

        const valeTrocar =
          resposta.status === 404 || resposta.status === 429 || resposta.status === 503 ||
          /model|not found|not_found|unsupported|high demand/i.test(mensagem);
        if (!valeTrocar) break;
      } catch (erro) {
        const abortado = erro?.name === 'AbortError';
        const limpo = String(erro?.cause?.code || erro?.message || erro)
          .replace(/(sk-|gsk_|AQ\.)[A-Za-z0-9._-]+/g, '$1***')
          .slice(0, 160);
        ultimo = {
          nome: etapa.nome,
          status: abortado ? 504 : 502,
          modelo,
          mensagem: abortado ? `Timeout (${etapa.timeoutMs}ms)` : limpo,
          bruto: '',
        };
        // Estouro dos 6000ms no primário cai imediatamente para o fallback Gemini (3000ms)
        break;
      } finally {
        clearTimeout(timer);
      }
    }
  }

  const nomeFalha = ultimo?.nome || nomePrimario;
  const status = ultimo?.status || 502;
  const mensagem = ultimo?.mensagem || 'Erro desconhecido';
  console.error(`[api/ai] ${nomeFalha} falhou (${status}): ${mensagem}`);

  return res.status(status === 429 ? 429 : 502).json({
    error: `Falha no provedor ${nomeFalha} (HTTP ${status}): ${mensagem}`,
    provider: nomeFalha,
    status,
    model: ultimo?.modelo || provedorPrimario.cadeia[0],
    tentativas: todasTentativas,
    detail: (ultimo?.bruto || '').slice(0, 800),
    hint: dicaPara(status, mensagem),
  });
}
