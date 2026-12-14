/**
 * api/polen-webhook.js — Webhook Oficial da Agente Pólen (WhatsApp / OpenBot)
 * ============================================================================
 * POST /api/polen-webhook?oficinaId=hubner_imoveis&token=<segredo>
 *
 * Fluxo ponta a ponta na estrutura canônica do projeto:
 *   1. Valida `oficinaId` e token em tempo constante (`configuracoes/polen`,
 *      `configuracoes/portais`, `POLEN_WEBHOOK_SECRET` ou `WEBHOOK_SECRET`,
 *      ou ID token Firebase — que vale só para a própria imobiliária, dono ou
 *      corretor, ou para o master da plataforma).
 *   2. Carrega `oficinas/{oficinaId}` e `oficinas/{oficinaId}/config/geral`,
 *      mesclando `polenConfig` (Core Geral + Camada Específica do tenant).
 *   3. Localiza lead existente em `oficinas/{oficinaId}/leads_imobi` pelo
 *      telefone normalizado e recupera histórico de conversa + dados do CRM.
 *   4. Chama o motor da Pólen via DeepSeek (`deepseek-chat` com fallback
 *      automático para `gemini`), extraindo `leadData`, `shouldHandoff` e
 *      `handoffSummary` sem vazar tags internas ao cliente.
 *   5. Cria/atualiza o lead em `oficinas/{oficinaId}/leads_imobi` e grava
 *      evento auditável em `oficinas/{oficinaId}/eventos_lead`.
 *   6. Dispara em background (assíncrono, sem atrasar o HTTP 200 do WhatsApp)
 *      o enriquecimento via Google Custom Search API assim que o lead informa
 *      nome + sobrenome e `polenConfig.recursos.enriquecimentoGoogle === true`.
 *   7. CADÊNCIA HUMANA (BUFFER FIRESTORE COM DEBOUNCE DE 5000ms + ATÉ 2 BALÕES):
 *      - Mensagens de um telefone são agrupadas em `polen_mensagens_buffer` por tenant;
 *        apenas a última chamada após 5s de silêncio processa a conversa;
 *      - O webhook devolve `messages` (quebradas por `\n\n`) e `typingDelaysMs`
 *        (`2500–4000ms` antes do 1º balão e `2000–3500ms` antes dos seguintes).
 * ============================================================================
 */

import { validarToken } from '../src/lib/portais.js';
import { normalizarPolenConfig, temNomeESobrenome } from '../src/data/polenPresets.js';
import { filtrarCatalogoDisponivel, normalizarGatilho } from '../src/lib/simuladorSofia.js';
import {
  DEBOUNCE_CLIENTE_POLEN_MS,
  calcularTypingDelaysMs,
  extrairRetornoPolen,
  montarCorpoSofia,
  quebrarEmBaloesWhatsApp,
} from '../src/agent/sofiaPrompt.js';
import { executarEnriquecimentoBackground, lerConfigGoogleSearch } from '../src/services/leadEnrichmentService.js';
import { distribuirLeadPolen } from '../src/lib/roletaPolen.js';
import {
  adicionarMensagemBufferPolen,
  concluirBufferPolen,
  marcarLeadComoAtendimentoPolen,
  obterFirestorePolenAdmin,
  reclamarBufferPolen,
} from './_polenAdmin.js';
import { verificarIdToken } from './_authToken.js';
import { separarGatilho } from './_gatilho.js';
import {
  adminDisponivel,
  atualizarDocumento,
  criarDocumento,
  erroDeCredencial,
  listarDocumentos,
  obterDocumento,
} from './_firestoreAdmin.js';

const RX_OFICINA = /^[A-Za-z0-9_-]{3,64}$/;
const MAX_HISTORICO_SALVO = 12;

const janelas = new Map();
function excedeuRateLimit(ip, max = 60) {
  const agora = Date.now();
  const w = janelas.get(ip);
  if (!w || agora - w.inicio > 60_000) {
    janelas.set(ip, { inicio: agora, total: 1 });
    return false;
  }
  w.total += 1;
  return w.total > max;
}

function lerCorpo(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  if (typeof req.body === 'string' && req.body.trim()) {
    try {
      return JSON.parse(req.body);
    } catch {
      const params = new URLSearchParams(req.body);
      return Object.fromEntries(params.entries());
    }
  }
  return {};
}

export function normalizarTelefoneLead(valor) {
  const digitos = String(valor || '')
    .replace(/@s\.whatsapp\.net|@c\.us|@lid/gi, '')
    .replace(/\D/g, '');
  if (digitos.length > 11 && digitos.startsWith('55')) return digitos.slice(2);
  return digitos;
}

/**
 * Extrai telefone, mensagem, nome de perfil e mídia de payloads variados
 * (OpenBot, Evolution API, Z-API, Cloud API ou JSON direto).
 */
export function interpretarMensagemEntrada(corpo = {}) {
  const data = corpo?.data && typeof corpo.data === 'object' ? corpo.data : corpo;
  const key = data?.key && typeof data.key === 'object' ? data.key : {};
  const msgObj = data?.message && typeof data.message === 'object' ? data.message : {};

  // Ignora mensagens enviadas pelo próprio bot (echo loop protection)
  const fromMe = Boolean(data?.fromMe ?? key?.fromMe ?? corpo?.fromMe);
  const origemPolenValor =
    corpo?.origemPolen ??
      data?.origemPolen ??
      msgObj?.origemPolen ??
      false;
  const origemPolen =
    origemPolenValor === true ||
    ['true', '1', 'polen', 'pólen'].includes(String(origemPolenValor).trim().toLowerCase());

  const telefoneBruto =
    corpo?.telefone ||
    corpo?.phone ||
    corpo?.from ||
    corpo?.sender ||
    data?.telefone ||
    data?.phone ||
    data?.from ||
    key?.remoteJid ||
    data?.remoteJid ||
    '';

  // Suporta rajadas agrupadas pelo debounce de 5000ms do gateway (`mensagensAgrupadas`)
  const agrupadas = Array.isArray(corpo?.mensagensAgrupadas)
    ? corpo.mensagensAgrupadas.map((m) => String(m ?? '').trim()).filter(Boolean).join('\n')
    : '';

  const textoMensagem = String(
    agrupadas ||
    (typeof corpo?.mensagem === 'string' ? corpo.mensagem : '') ||
    (typeof corpo?.message === 'string' ? corpo.message : '') ||
    (typeof corpo?.text === 'string' ? corpo.text : '') ||
    (typeof corpo?.body === 'string' ? corpo.body : '') ||
    (typeof data?.text === 'string' ? data.text : '') ||
    data?.text?.message ||
    msgObj?.conversation ||
    msgObj?.extendedTextMessage?.text ||
    '',
  ).trim();

  const nomeContato = String(
    corpo?.pushName ||
    corpo?.nomeContato ||
    corpo?.senderName ||
    data?.pushName ||
    data?.senderName ||
    '',
  ).trim().slice(0, 100);

  const recebeuAudio = Boolean(
    corpo?.tipoMidia === 'audio' ||
    data?.messageType === 'audioMessage' ||
    msgObj?.audioMessage,
  );

  const arquivos = Array.isArray(corpo?.arquivos) ? corpo.arquivos : [];

  return {
    fromMe,
    origemPolen,
    telefone: normalizarTelefoneLead(telefoneBruto),
    telefoneBruto: String(telefoneBruto || '').trim(),
    mensagem: textoMensagem,
    nomeContato,
    recebeuAudio,
    arquivos,
  };
}

function extrairNumeroOrcamento(faixaValor) {
  const txt = String(faixaValor || '').toLowerCase();
  if (!txt) return 0;
  const limpo = txt.replace(/r\$\s*/gi, '').trim();
  const milMatch = limpo.match(/(\d+(?:[.,]\d+)?)\s*mil\b/);
  if (milMatch) {
    const n = Number(milMatch[1].replace(',', '.'));
    return Number.isFinite(n) ? Math.round(n * 1000) : 0;
  }
  const numBruto = Number(limpo.replace(/\./g, '').replace(',', '.').replace(/[^\d.]/g, ''));
  return Number.isFinite(numBruto) && numBruto > 0 ? Math.round(numBruto) : 0;
}

function lerChaveEnv(nome) {
  const b = globalThis.process?.env?.[nome];
  if (!b) return '';
  return String(b).trim().replace(/^bearer\s+/i, '').replace(/^["']|["']$/g, '').trim();
}

/**
 * Executa a chamada de IA no servidor (DeepSeek primário em 6000ms -> fallback
 * imediato Gemini Flash em 3000ms), respeitando o teto rígido de 10s da Vercel Hobby.
 */
async function chamarMotorIAServidor(corpoIA, fetchImpl = globalThis.fetch) {
  const provedores = {
    deepseek: {
      tipo: 'openai',
      url: 'https://api.deepseek.com/chat/completions',
      chave: lerChaveEnv('DEEPSEEK_API_KEY'),
      modelos: ['deepseek-chat'],
    },
    gemini: {
      tipo: 'gemini',
      chave: lerChaveEnv('GEMINI_API_KEY'),
      modelos: ['gemini-3.5-flash-lite'],
    },
  };

  const ordem = [];
  const prim = provedores[corpoIA.provider] || provedores.deepseek;
  if (prim?.chave) {
    ordem.push({
      nome: corpoIA.provider || 'deepseek',
      ...prim,
      timeoutMs: 6000,
      maxTokens: Math.min(corpoIA.maxTokens ?? 350, 380),
    });
  }
  if (corpoIA.fallbackProvider && provedores[corpoIA.fallbackProvider]?.chave && corpoIA.fallbackProvider !== corpoIA.provider) {
    ordem.push({
      nome: corpoIA.fallbackProvider,
      ...provedores[corpoIA.fallbackProvider],
      timeoutMs: 3000,
      maxTokens: Math.min(corpoIA.maxTokens ?? 350, 450),
    });
  }
  if (!ordem.length && provedores.gemini.chave) {
    ordem.push({ nome: 'gemini', ...provedores.gemini, timeoutMs: 6000, maxTokens: 400 });
  }
  if (!ordem.length) {
    throw new Error('Nenhuma chave de IA (DEEPSEEK_API_KEY / GEMINI_API_KEY) configurada no servidor.');
  }

  const mensagens = [
    ...(corpoIA.systemPrompt ? [{ role: 'system', content: corpoIA.systemPrompt }] : []),
    ...(Array.isArray(corpoIA.messages) ? corpoIA.messages : []),
    ...(corpoIA.prompt ? [{ role: 'user', content: corpoIA.prompt }] : []),
  ];

  let ultimoErro = 'Falha desconhecida na IA';

  for (const prov of ordem) {
    for (const modelo of prov.modelos) {
      const controle = new AbortController();
      const timer = setTimeout(() => controle.abort(), prov.timeoutMs);
      try {
        let r;
        if (prov.tipo === 'gemini') {
          const sistema = mensagens.filter((m) => m.role === 'system').map((m) => m.content).join('\n');
          const contents = mensagens
            .filter((m) => m.role !== 'system')
            .map((m) => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.content }] }));
          r = await fetchImpl(`https://generativelanguage.googleapis.com/v1beta/models/${modelo}:generateContent`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'x-goog-api-key': prov.chave },
            body: JSON.stringify({
              contents,
              generationConfig: {
                temperature: corpoIA.temperature ?? 0.25,
                maxOutputTokens: prov.maxTokens,
              },
              ...(sistema ? { systemInstruction: { parts: [{ text: sistema }] } } : {}),
            }),
            signal: controle.signal,
          });
        } else {
          r = await fetchImpl(prov.url, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${prov.chave}`,
            },
            body: JSON.stringify({
              model: modelo,
              messages: mensagens,
              temperature: corpoIA.temperature ?? 0.25,
              max_tokens: prov.maxTokens,
            }),
            signal: controle.signal,
          });
        }

        const bruto = await r.text();
        if (!r.ok) {
          ultimoErro = `${prov.nome}/${modelo} HTTP ${r.status}: ${bruto.slice(0, 160)}`;
          break;
        }

        const dados = JSON.parse(bruto);
        const textoCru = prov.tipo === 'gemini'
          ? (dados?.candidates?.[0]?.content?.parts || []).map((p) => p?.text || '').join('').trim()
          : (dados?.choices?.[0]?.message?.content || '').trim();

        if (!textoCru) {
          ultimoErro = `${prov.nome}/${modelo}: resposta vazia`;
          break;
        }

        const { texto, gatilho, polenMeta } = separarGatilho(textoCru);
        return { text: texto, provider: prov.nome, model: modelo, gatilho, polenMeta };
      } catch (e) {
        const abortado = e?.name === 'AbortError';
        ultimoErro = abortado
          ? `${prov.nome}/${modelo}: timeout (${prov.timeoutMs}ms)`
          : `${prov.nome}/${modelo}: ${String(e?.message || e).slice(0, 140)}`;
        break;
      } finally {
        clearTimeout(timer);
      }
    }
  }

  throw new Error(ultimoErro);
}

/** Papéis de conta que operam a própria imobiliária no webhook da Pólen. */
const PAPEIS_MEMBRO_IMOBILIARIA = ['dono', 'admin', 'gerente', 'corretor', 'master'];

/**
 * Quem pode usar o webhook da Pólen com um ID token do Firebase — função pura.
 * ============================================================================
 * Regra: o token vale só para a PRÓPRIA imobiliária (dono ou corretor/membro
 * da equipe) ou para o master da plataforma, que atende qualquer imobiliária.
 * Conta de uma imobiliária nunca acede a outra por este caminho.
 *
 * @returns {{ok: true, papel: string} | {ok: false, codigo: string, mensagem: string}}
 */
export function decidirAcessoImobiliaria({ uid, claims = {}, oficinaId, vinculo = {} } = {}) {
  const solicitante = String(uid ?? '').trim();
  const id = String(oficinaId ?? '').trim();

  if (!solicitante || !id) {
    return {
      ok: false,
      codigo: 'unauthenticated',
      mensagem: 'Sessão sem imobiliária vinculada. Entre novamente para continuar.',
    };
  }

  if (claims?.admin === true) {
    return { ok: true, papel: 'master' };
  }

  const donoUid = String(vinculo.donoUid ?? '').trim();
  const uidDaImobiliaria = String(vinculo.uidDaImobiliaria ?? '').trim();
  if (solicitante === id || (donoUid && donoUid === solicitante) || (uidDaImobiliaria && uidDaImobiliaria === solicitante)) {
    return { ok: true, papel: 'dono' };
  }

  const papel = String(vinculo.papel ?? '').trim().toLowerCase();
  if (vinculo.membroEquipe === true) {
    const papelNaEquipe = PAPEIS_MEMBRO_IMOBILIARIA.includes(papel) ? papel : 'corretor';
    return { ok: true, papel: papelNaEquipe };
  }

  if (vinculo.oficinaDoUsuario && String(vinculo.oficinaDoUsuario).trim() === id) {
    return { ok: true, papel: PAPEIS_MEMBRO_IMOBILIARIA.includes(papel) ? papel : 'corretor' };
  }

  return {
    ok: false,
    codigo: 'permission-denied',
    mensagem: 'Esta conta não tem acesso a outra imobiliária.',
  };
}

/**
 * Vínculo do usuário autenticado com a imobiliária pedida, lido pelo Admin SDK
 * (ignora as rules): `usuarios/{uid}`, `oficinas/{oficinaId}` e a equipe.
 */
async function resolverVinculoDaImobiliaria(dbDeps, uid, oficinaId) {
  try {
    const [usuario, imobiliaria, membroEquipe] = await Promise.all([
      dbDeps.obterDocumento(`usuarios/${uid}`).catch(() => null),
      dbDeps.obterDocumento(`oficinas/${oficinaId}`).catch(() => null),
      dbDeps.obterDocumento(`oficinas/${oficinaId}/equipe/${uid}`).catch(() => null),
    ]);
    return {
      donoUid: String(imobiliaria?.donoUid || '').trim(),
      uidDaImobiliaria: String(imobiliaria?.uid || '').trim(),
      oficinaDoUsuario: String(usuario?.oficinaId || '').trim(),
      papel: String(usuario?.papel || '').trim().toLowerCase(),
      membroEquipe: Boolean(membroEquipe),
    };
  } catch (erro) {
    console.warn('[polen-webhook] vínculo da imobiliária indisponível:', erro?.message || erro);
    return { donoUid: '', uidDaImobiliaria: '', oficinaDoUsuario: '', papel: '', membroEquipe: false };
  }
}

async function autorizarWebhook(req, oficinaId, dbDeps, verificarTokenImpl = verificarIdToken) {
  const tokenRecebido = String(
    req.query?.token ||
    req.headers?.['x-polen-token'] ||
    req.headers?.['x-webhook-secret'] ||
    '',
  ).trim();

  const authHeader = String(req.headers?.authorization || req.headers?.Authorization || '').trim();

  // 1. Segredo global de webhook no ambiente (OpenBot / conector WhatsApp)
  const segredoEnv = lerChaveEnv('POLEN_WEBHOOK_SECRET') || lerChaveEnv('WEBHOOK_SECRET');
  if (tokenRecebido && segredoEnv && validarToken(tokenRecebido, segredoEnv)) {
    return { ok: true, via: 'env_secret' };
  }
  if (authHeader.toLowerCase().startsWith('bearer ') && segredoEnv) {
    const bearer = authHeader.slice(7).trim();
    if (validarToken(bearer, segredoEnv)) return { ok: true, via: 'bearer_secret' };
  }

  // 2. Token específico da oficina em `configuracoes/polen` ou `configuracoes/portais`
  if (tokenRecebido) {
    const docPolen = await dbDeps.obterDocumento(`oficinas/${oficinaId}/configuracoes/polen`).catch(() => null);
    if (docPolen?.token && docPolen.ativo !== false && validarToken(tokenRecebido, docPolen.token)) {
      return { ok: true, via: 'tenant_polen_token' };
    }
    const docPortais = await dbDeps.obterDocumento(`oficinas/${oficinaId}/configuracoes/portais`).catch(() => null);
    if (docPortais?.token && docPortais.ativo !== false && validarToken(tokenRecebido, docPortais.token)) {
      return { ok: true, via: 'tenant_portal_token' };
    }
  }

  // 3. ID token Firebase — vale só para a PRÓPRIA imobiliária (dono ou
  //    corretor/membro da equipe) ou para o master da plataforma. Antes da
  //    D-23.38 qualquer token válido abria qualquer `oficinaId`.
  if (authHeader) {
    const verificado = await verificarTokenImpl(authHeader).catch(() => ({ ok: false }));
    if (verificado?.ok) {
      const vinculo = await resolverVinculoDaImobiliaria(dbDeps, verificado.uid, oficinaId);
      const acesso = decidirAcessoImobiliaria({
        uid: verificado.uid,
        claims: verificado.claims || {},
        oficinaId,
        vinculo,
      });
      if (acesso.ok) {
        return { ok: true, via: 'firebase_auth', uid: verificado.uid, papel: acesso.papel };
      }
      return { ok: false, status: 403, motivo: acesso.codigo };
    }
  }

  return { ok: false };
}

/**
 * Factory para injeção de dependências em testes automatizados sem rede.
 */
export function criarPolenWebhookHandler(deps = {}) {
  const dbDeps = {
    adminDisponivel: deps.adminDisponivel || adminDisponivel,
    obterDocumento: deps.obterDocumento || obterDocumento,
    listarDocumentos: deps.listarDocumentos || listarDocumentos,
    criarDocumento: deps.criarDocumento || criarDocumento,
    atualizarDocumento: deps.atualizarDocumento || atualizarDocumento,
  };
  const fetchImpl = deps.fetchImpl || globalThis.fetch;
  const chamarIA = deps.chamarIA || ((corpoIA) => chamarMotorIAServidor(corpoIA, fetchImpl));
  const verificarToken = deps.verificarToken || verificarIdToken;
  const env = deps.env || globalThis.process?.env || {};
  const esperar = deps.esperar || ((ms) => new Promise((resolve) => setTimeout(resolve, ms)));
  const debounceMs = Number.isFinite(deps.debounceMs)
    ? Math.max(0, deps.debounceMs)
    : DEBOUNCE_CLIENTE_POLEN_MS;
  const obterDbBuffer = () => deps.dbBuffer || (
    deps.adicionarMensagemBuffer && deps.reclamarBuffer && deps.concluirBuffer
      ? null
      : obterFirestorePolenAdmin(env)
  );
  const adicionarAoBuffer = deps.adicionarMensagemBuffer || adicionarMensagemBufferPolen;
  const reclamarBuffer = deps.reclamarBuffer || reclamarBufferPolen;
  const concluirBuffer = deps.concluirBuffer || concluirBufferPolen;
  const marcarStatusPolen = deps.marcarStatusPolen || ((args) =>
    marcarLeadComoAtendimentoPolen({
      ...args,
      db: deps.dbDistribuicao || obterFirestorePolenAdmin(env),
    }));

  return async function handler(req, res) {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, x-polen-token, x-webhook-secret');

    if (req.method === 'OPTIONS') return res.status(204).end();

    const corpo = lerCorpo(req);
    const oficinaId = String(req.query?.oficinaId || corpo?.oficinaId || '').trim();

    if (req.method === 'GET') {
      const googleCfg = lerConfigGoogleSearch(env);
      return res.status(200).json({
        ok: true,
        servico: 'polen-webhook',
        oficinaId: oficinaId || null,
        firestoreAdmin: dbDeps.adminDisponivel(),
        deepseekConfigurado: Boolean(lerChaveEnv('DEEPSEEK_API_KEY')),
        geminiFallbackConfigurado: Boolean(lerChaveEnv('GEMINI_API_KEY')),
        googleSearchConfigurado: googleCfg.configurado,
      });
    }

    if (req.method !== 'POST') {
      return res.status(405).json({ error: 'Use POST (ou GET para diagnóstico)' });
    }

    if (!RX_OFICINA.test(oficinaId)) {
      return res.status(400).json({ error: 'oficinaId inválido ou ausente' });
    }

    if (!dbDeps.adminDisponivel()) {
      return res.status(503).json(erroDeCredencial());
    }

    const ip = String(req.headers?.['x-forwarded-for'] || '').split(',')[0].trim() || 'desconhecido';
    if (excedeuRateLimit(ip)) {
      return res.status(429).json({ error: 'Muitas requisições' });
    }

    const auth = deps.ignorarAuth
      ? { ok: true, via: 'test' }
      : await autorizarWebhook(req, oficinaId, dbDeps, verificarToken);
    if (!auth.ok) {
      const semPermissao = auth.status === 403;
      return res.status(semPermissao ? 403 : 401).json({
        error: semPermissao ? 'Acesso negado a esta imobiliária' : 'Não autorizado',
        hint: semPermissao
          ? 'O ID token do Firebase só acede à própria imobiliária (dono ou corretor). O master da plataforma acede a qualquer uma.'
          : 'Envie ?token=<segredo>, cabeçalho x-polen-token ou Authorization: Bearer <token>.',
      });
    }

    let bufferAtivo = null;
    try {
      const entrada = interpretarMensagemEntrada(corpo);
      if (entrada.fromMe) {
        if (entrada.origemPolen) {
          return res.status(200).json({ ok: true, ignorado: true, motivo: 'mensagem_propria_polen' });
        }
        if (!entrada.telefone) {
          return res.status(200).json({ ok: true, ignorado: true, motivo: 'mensagem_manual_sem_telefone' });
        }

        const leadsDaImobiliaria = await dbDeps.listarDocumentos(
          `oficinas/${oficinaId}/leads_imobi`,
          { pageSize: 300 },
        );
        const leadManual = (Array.isArray(leadsDaImobiliaria) ? leadsDaImobiliaria : []).find(
          (lead) => normalizarTelefoneLead(lead?.telefone) === entrada.telefone,
        );
        if (leadManual?.id) {
          await dbDeps.atualizarDocumento(
            `oficinas/${oficinaId}/leads_imobi/${leadManual.id}`,
            {
              statusAtendimento: 'atendimento_humano',
              atendimentoHumanoEm: new Date(),
            },
          );
        }
        return res.status(200).json({
          ok: true,
          pausado: true,
          motivo: leadManual ? 'resposta_manual_corretor' : 'mensagem_manual_sem_lead',
          ...(leadManual?.id ? { leadId: leadManual.id } : {}),
        });
      }

      const [docOficina, docConfigGeral] = await Promise.all([
        dbDeps.obterDocumento(`oficinas/${oficinaId}`),
        dbDeps.obterDocumento(`oficinas/${oficinaId}/config/geral`),
      ]);

      if (!docOficina && !docConfigGeral) {
        return res.status(404).json({ error: `Oficina '${oficinaId}' não encontrada no Firestore` });
      }

      const polenConfigBruto = docConfigGeral?.polenConfig || docOficina?.polenConfig || {};
      const polenConfig = normalizarPolenConfig(polenConfigBruto, docOficina || docConfigGeral || {});

      if (!polenConfig.ativa) {
        return res.status(200).json({ ok: true, ignorado: true, motivo: 'polen_desativada' });
      }

      if (!entrada.telefone) {
        return res.status(422).json({ error: 'Telefone do remetente ausente no payload' });
      }

      // Tratamento seguro de áudio recebido quando flag `transcreverAudioRecebido` está desligada
      let mensagemProcessada = entrada.mensagem;
      if (!mensagemProcessada && entrada.recebeuAudio) {
        if (!polenConfig.recursos.transcreverAudioRecebido) {
          const replyAudioOff = `Oi! Aqui é a Pólen, da ${polenConfig.imobiliaria.nome || 'imobiliária'} 😊\n\nNo momento estou em atendimento rápido por texto — pode me escrever em poucas palavras como posso te ajudar hoje?`;
          const messagesAudioOff = quebrarEmBaloesWhatsApp(replyAudioOff);
          const typingDelaysAudioOff = calcularTypingDelaysMs(messagesAudioOff, { minMs: 1500, maxMs: 3500 });
          return res.status(200).json({
            ok: true,
            oficinaId,
            reply: replyAudioOff,
            replyMessage: replyAudioOff,
            messages: messagesAudioOff,
            typingDelaysMs: typingDelaysAudioOff,
            shouldHandoff: false,
            recursos: {
              transcreverAudioRecebido: false,
              responderComAudio: polenConfig.recursos.responderComAudio,
              enriquecimentoDisparado: false,
            },
          });
        }
        mensagemProcessada = 'Segue mensagem de áudio do cliente.';
      }

      if (!mensagemProcessada) {
        return res.status(422).json({ error: 'Mensagem de texto vazia' });
      }

      // 1. Consulta histórico prévio em `oficinas/{oficinaId}/leads_imobi` e catálogo `imoveis_imobi`
      const [todosLeads, todosImoveis] = await Promise.all([
        dbDeps.listarDocumentos(`oficinas/${oficinaId}/leads_imobi`, { pageSize: 300 }),
        dbDeps.listarDocumentos(`oficinas/${oficinaId}/imoveis_imobi`, { pageSize: 300 }),
      ]);

      let leadExistente = (Array.isArray(todosLeads) ? todosLeads : []).find(
        (l) => normalizarTelefoneLead(l?.telefone) === entrada.telefone,
      ) || null;

      if (leadExistente?.statusAtendimento === 'atendimento_humano') {
        return res.status(200).json({
          ok: true,
          ignorado: true,
          motivo: 'atendimento_humano',
          leadId: leadExistente.id,
        });
      }

      const dbBuffer = obterDbBuffer();
      const bufferEntrada = await adicionarAoBuffer({
        db: dbBuffer,
        imobiliariaId: oficinaId,
        telefone: entrada.telefone,
        mensagem: mensagemProcessada,
      });
      const versaoBuffer = bufferEntrada?.version;
      if (!versaoBuffer) {
        throw new Error('O buffer Firestore da Pólen não retornou uma versão válida.');
      }
      bufferAtivo = { db: dbBuffer, telefone: entrada.telefone, version: versaoBuffer };
      await esperar(debounceMs);

      const mensagensBuffer = await reclamarBuffer({
        ...bufferAtivo,
        imobiliariaId: oficinaId,
      });
      if (!Array.isArray(mensagensBuffer) || !mensagensBuffer.length) {
        bufferAtivo = null;
        return res.status(202).json({
          ok: true,
          buffered: true,
          motivo: 'aguardando_debounce',
          debounceWindowMs: debounceMs,
        });
      }
      mensagemProcessada = mensagensBuffer.join('\n');

      const leadsAtualizados = await dbDeps.listarDocumentos(
        `oficinas/${oficinaId}/leads_imobi`,
        { pageSize: 300 },
      );
      leadExistente = (Array.isArray(leadsAtualizados) ? leadsAtualizados : []).find(
        (lead) => normalizarTelefoneLead(lead?.telefone) === entrada.telefone,
      ) || leadExistente;
      if (leadExistente?.statusAtendimento === 'atendimento_humano') {
        await concluirBuffer({ ...bufferAtivo, imobiliariaId: oficinaId });
        bufferAtivo = null;
        return res.status(200).json({
          ok: true,
          ignorado: true,
          motivo: 'atendimento_humano',
          leadId: leadExistente.id,
        });
      }

      const catalogoDisponivel = filtrarCatalogoDisponivel(todosImoveis);
      const historicoPrevio = Array.isArray(leadExistente?.historicoPolen)
        ? leadExistente.historicoPolen.filter((m) => m && typeof m.content === 'string')
        : [];

      const mensagensConversa = [
        ...historicoPrevio,
        { role: 'user', content: mensagemProcessada },
      ];

      // 2. Monta corpo híbrido da Pólen e chama DeepSeek (com fallback Gemini)
      const corpoIA = montarCorpoSofia({
        historico: mensagensConversa,
        catalogoImoveis: catalogoDisponivel,
        modo: 'atendimento',
        nomeImobiliaria: polenConfig.imobiliaria.nome,
        arquivos: polenConfig.recursos.transcreverAudioRecebido ? entrada.arquivos : [],
        polenConfig,
        leadExistente: polenConfig.recursos.consultarHistoricoCrm ? leadExistente : null,
        provider: polenConfig.provider || 'deepseek',
      });

      const respostaIA = await chamarIA(corpoIA);

      // 3. Extrai retorno limpo + leadData + shouldHandoff + handoffSummary
      const extraido = extrairRetornoPolen({
        textoBruto: respostaIA?.text || '',
        gatilhoExterno: normalizarGatilho(respostaIA?.gatilho),
        polenMetaExterno: respostaIA?.polenMeta || null,
        mensagens: mensagensConversa,
        leadExistente,
        telefone: entrada.telefone,
        polenConfig,
        enrichmentProfile: leadExistente?.enrichmentProfile || null,
      });

      const agora = new Date();
      const historicoAtualizado = [
        ...mensagensConversa,
        { role: 'assistant', content: extraido.texto },
      ].slice(-MAX_HISTORICO_SALVO);

      const nomeLeadFinal =
        extraido.leadData.nomeCompleto ||
        leadExistente?.nome ||
        entrada.nomeContato ||
        `Lead WhatsApp (${entrada.telefone.slice(-4)})`;
      const resumoPolen = {
        nomeCompleto:
          extraido.leadData.nomeCompleto ||
          leadExistente?.resumoPolen?.nomeCompleto ||
          '',
        objetivo:
          extraido.leadData.objetivo ||
          leadExistente?.resumoPolen?.objetivo ||
          '',
        perfil:
          extraido.leadData.perfil ||
          extraido.leadData.mentalidade ||
          leadExistente?.resumoPolen?.perfil ||
          extraido.leadData.interesse ||
          leadExistente?.interesse ||
          '',
        regiao:
          extraido.leadData.bairro ||
          leadExistente?.resumoPolen?.regiao ||
          polenConfig.baseLocalConfirmada?.regiao ||
          polenConfig.imobiliaria.cidade ||
          '',
        resumo:
          extraido.handoffSummary ||
          leadExistente?.resumoPolen?.resumo ||
          '',
        dossiePublico:
          leadExistente?.resumoPolen?.dossiePublico ||
          leadExistente?.enrichmentProfile ||
          null,
      };

      const orcamentoNum = extrairNumeroOrcamento(extraido.leadData.faixaValor) || Number(leadExistente?.orcamento) || 0;
      const novoEstagio = extraido.shouldHandoff
        ? 'Qualificado IA'
        : (leadExistente?.estagio || 'Novo Lead');

      const payloadLead = {
        nome: nomeLeadFinal,
        ...(extraido.leadData.nomeCompleto ? { nomeCompleto: extraido.leadData.nomeCompleto } : {}),
        telefone: entrada.telefone,
        interesse:
          extraido.leadData.interesse ||
          leadExistente?.interesse ||
          (polenConfig.campanhaAtiva?.ativa ? polenConfig.campanhaAtiva.nome : 'Atendimento WhatsApp Pólen'),
        bairro:
          extraido.leadData.bairro ||
          leadExistente?.bairro ||
          polenConfig.imobiliaria.cidade ||
          'A definir',
        orcamento: orcamentoNum,
        estagio: novoEstagio,
        ...(!leadExistente?.id
          ? { statusAtendimento: extraido.shouldHandoff ? 'aguardando_corretor' : 'ia_polen' }
          : {}),
        origem: leadExistente?.origem || 'WhatsApp Pólen 24h',
        leadData: extraido.leadData,
        resumoPolen,
        shouldHandoff: extraido.shouldHandoff,
        handoffSummary: extraido.handoffSummary,
        whatsappTransbordo: polenConfig.imobiliaria.whatsappTransbordo || '',
        historicoPolen: historicoAtualizado,
        ultimoContatoEm: agora,
        ...(novoEstagio !== leadExistente?.estagio ? { etapaAlteradaEm: agora } : {}),
      };

      let leadSalvo;
      if (leadExistente?.id) {
        leadSalvo = await dbDeps.atualizarDocumento(
          `oficinas/${oficinaId}/leads_imobi/${leadExistente.id}`,
          payloadLead,
        );
      } else {
        leadSalvo = await dbDeps.criarDocumento(`oficinas/${oficinaId}/leads_imobi`, {
          ...payloadLead,
          data_registro: agora.toISOString(),
          criadoEm: agora,
          recebidoPorWebhook: true,
        });
      }

      const leadId = leadSalvo?.id || leadExistente?.id;
      let distribuicaoLead = null;
      if (leadExistente?.id && extraido.shouldHandoff !== true) {
        const statusAtualizado = await marcarStatusPolen({
          imobiliariaId: oficinaId,
          leadId,
        });
        if (!statusAtualizado) {
          await concluirBuffer({ ...bufferAtivo, imobiliariaId: oficinaId });
          bufferAtivo = null;
          return res.status(200).json({
            ok: true,
            ignorado: true,
            motivo: 'atendimento_humano',
            leadId,
          });
        }
      }
      if (extraido.shouldHandoff === true) {
        try {
          distribuicaoLead = await (deps.distribuirLeadPolen || ((args) =>
            distribuirLeadPolen({
              ...args,
              db: deps.dbDistribuicao || obterFirestorePolenAdmin(env),
            })))({
            imobiliariaId: oficinaId,
            leadId,
            leadData: payloadLead,
          });
          if (!distribuicaoLead?.ok) {
            console.warn('[polen-webhook] Handoff sem atribuição automática:', distribuicaoLead?.motivo || 'resultado inválido');
            if (distribuicaoLead?.motivo === 'atendimento_humano') {
              await concluirBuffer({ ...bufferAtivo, imobiliariaId: oficinaId });
              bufferAtivo = null;
              return res.status(200).json({
                ok: true,
                ignorado: true,
                motivo: 'atendimento_humano',
                leadId,
              });
            }
          }
        } catch (erroDistribuicao) {
          distribuicaoLead = {
            ok: false,
            motivo: 'falha_distribuicao',
            erro: String(erroDistribuicao?.message || erroDistribuicao).slice(0, 180),
          };
          console.error('[polen-webhook] Falha ao distribuir lead Pólen:', distribuicaoLead.erro);
        }
      }

      // 4. Registra evento na subcoleção canônica `eventos_lead`
      await dbDeps.criarDocumento(`oficinas/${oficinaId}/eventos_lead`, {
        leadId,
        telefone: entrada.telefone.slice(0, 20),
        tipo: extraido.shouldHandoff ? 'handoff_polen' : 'atendimento_polen',
        canal: 'whatsapp_polen',
        descricao: extraido.shouldHandoff
          ? `Transbordo Pólen acionado para ${nomeLeadFinal} (${payloadLead.interesse})`.slice(0, 480)
          : `Mensagem atendida pela Pólen (${respostaIA?.provider || 'deepseek'})`.slice(0, 480),
        autor: 'Pólen IA',
        metadados: {
          provider: respostaIA?.provider || 'deepseek',
          shouldHandoff: extraido.shouldHandoff,
          distribuicaoLead,
          objetivo: extraido.leadData.objetivo,
        },
        criadoEm: agora,
      });

      // 5. Enriquecimento Google Search em background (assíncrono, não bloqueia resposta)
      const jaEnriquecidoMesmoNome =
        (leadExistente?.enrichmentProfile?.nomeConsultado ||
          leadExistente?.resumoPolen?.dossiePublico?.nomeConsultado) === extraido.leadData.nomeCompleto;

      const deveEnriquecer = Boolean(
        polenConfig.recursos.enriquecimentoGoogle &&
        temNomeESobrenome(extraido.leadData.nomeCompleto) &&
        !jaEnriquecidoMesmoNome,
      );

      let promessaBackground = null;
      if (deveEnriquecer && leadId) {
        promessaBackground = executarEnriquecimentoBackground({
          oficinaId,
          leadId,
          leadData: extraido.leadData,
          resumoPolen,
          telefone: entrada.telefone,
          polenConfig,
          atualizarDocFn: dbDeps.atualizarDocumento,
          criarEventoFn: dbDeps.criarDocumento,
          chamarIA,
          env,
          fetchImpl,
        }).catch((err) => {
          console.error('[polen-webhook] Erro no enriquecimento background:', err?.message || err);
        });

        // Se o runtime serverless expuser `waitUntil`, registra para não encerrar antes de concluir
        if (typeof req?.waitUntil === 'function') {
          req.waitUntil(promessaBackground);
        }
      }

      // Determina se o conector deve sintetizar áudio na resposta (recurso futuro preparado)
      const deveResponderAudio =
        polenConfig.recursos.responderComAudio === 'sempre' ||
        (polenConfig.recursos.responderComAudio === 'quando_receber_audio' && entrada.recebeuAudio);

      const messages = quebrarEmBaloesWhatsApp(extraido.texto);
      const replyFormatada = messages.join('\n\n');
      const typingDelaysMs = calcularTypingDelaysMs(messages, {
        minPrimeiroMs: 2500,
        maxPrimeiroMs: 4000,
        minSeguinteMs: 2000,
        maxSeguinteMs: 3500,
      });

      if (bufferAtivo) {
        await concluirBuffer({ ...bufferAtivo, imobiliariaId: oficinaId });
        bufferAtivo = null;
      }

      return res.status(200).json({
        ok: true,
        oficinaId,
        leadId,
        provider: respostaIA?.provider || 'deepseek',
        reply: replyFormatada,
        replyMessage: replyFormatada,
        messages,
        typingDelaysMs,
        debounceWindowMs: DEBOUNCE_CLIENTE_POLEN_MS,
        leadData: extraido.leadData,
        shouldHandoff: extraido.shouldHandoff,
        handoffSummary: extraido.handoffSummary,
        resumoPolen,
        distribuicaoLead,
        whatsappTransbordo: polenConfig.imobiliaria.whatsappTransbordo || '',
        recursos: {
          responderComAudio: polenConfig.recursos.responderComAudio,
          deveResponderEmAudio: deveResponderAudio,
          transcreverAudioRecebido: polenConfig.recursos.transcreverAudioRecebido,
          enriquecimentoDisparado: deveEnriquecer,
        },
        ...(deps.exporPromessaBackground && promessaBackground ? { _backgroundPromise: promessaBackground } : {}),
      });
    } catch (erro) {
      if (erro?.semCredencial) return res.status(503).json(erroDeCredencial());
      console.error('[polen-webhook]', erro?.message || erro);
      return res.status(500).json({
        error: 'Falha ao processar mensagem na Pólen',
        detail: String(erro?.message || erro).slice(0, 220),
      });
    }
  };
}

export default criarPolenWebhookHandler();
