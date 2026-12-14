/**
 * src/services/leadEnrichmentService.js
 * ============================================================================
 * Enriquecimento assíncrono (background) de leads da Pólen via Google Custom
 * Search API + síntese executiva pelo DeepSeek (`api/ai.js`).
 *
 * REGRAS DE SEGURANÇA E LGPD:
 *   1. Só dispara quando `polenConfig.recursos.enriquecimentoGoogle === true`
 *      e o lead informou nome + sobrenome reais (`temNomeESobrenome`).
 *   2. Consulta exclusivamente fontes públicas indexadas pelo Google Search:
 *        - `"${nomeCompleto}" "${cidade}"`
 *        - `"${nomeCompleto}" (LinkedIn OR Instagram OR empresa)`
 *   3. Fallback seguro caso `GOOGLE_SEARCH_API_KEY` ou `GOOGLE_SEARCH_CX` não
 *      estejam configuradas no ambiente (nunca quebra nem atrasa o WhatsApp).
 *   4. Uso estritamente interno para o dossiê do corretor (`enrichmentProfile`,
 *      `resumoPolen.dossiePublico` e `handoffSummary`) — jamais exposto ao cliente.
 * ============================================================================
 */

import { temNomeESobrenome } from '../data/polenPresets.js';
import { gerarHandoffSummary, linhaSegura } from '../agent/sofiaPrompt.js';

const GOOGLE_CSE_URL = 'https://www.googleapis.com/customsearch/v1';
const TIMEOUT_GOOGLE_MS = 8000;
const ENV_DEFAULT = import.meta.env || globalThis.process?.env || {};

const NIVEIS_CONFIANCA_VALIDOS = new Set(['alto', 'medio', 'baixo']);

function limparChaveEnv(valor) {
  if (!valor) return '';
  return String(valor).trim().replace(/^["']|["']$/g, '').trim();
}

export function lerConfigGoogleSearch(env = ENV_DEFAULT) {
  const apiKey = limparChaveEnv(env?.GOOGLE_SEARCH_API_KEY);
  const cx = limparChaveEnv(env?.GOOGLE_SEARCH_CX || env?.GOOGLE_CSE_ID);
  return {
    configurado: Boolean(apiKey && cx),
    apiKey,
    cx,
  };
}

/** Monta as 2 queries estratégicas de enriquecimento público do lead. */
export function montarQueriesEnriquecimento(nomeCompleto, cidade = '') {
  const nome = linhaSegura(nomeCompleto, 100);
  const cid = linhaSegura(cidade, 60).replace(/\s*-\s*[A-Z]{2}$/i, '').trim();
  const q1 = cid ? `"${nome}" "${cid}"` : `"${nome}"`;
  const q2 = `"${nome}" (LinkedIn OR Instagram OR empresa)`;
  return [q1, q2];
}

async function executarQueryGoogle({ query, apiKey, cx, fetchImpl }) {
  const url = new URL(GOOGLE_CSE_URL);
  url.searchParams.set('key', apiKey);
  url.searchParams.set('cx', cx);
  url.searchParams.set('q', query);
  url.searchParams.set('num', '5');
  url.searchParams.set('hl', 'pt-BR');
  url.searchParams.set('gl', 'br');

  const r = await fetchImpl(url.toString(), {
    method: 'GET',
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(TIMEOUT_GOOGLE_MS),
  });

  if (!r.ok) {
    const txt = await r.text().catch(() => '');
    throw new Error(`Google Search HTTP ${r.status}: ${txt.slice(0, 140)}`);
  }

  const dados = await r.json().catch(() => ({}));
  const itens = Array.isArray(dados?.items) ? dados.items : [];
  return itens.map((item) => ({
    titulo: linhaSegura(item?.title, 140),
    link: String(item?.link || '').trim().slice(0, 300),
    snippet: linhaSegura(item?.snippet, 260),
  })).filter((i) => i.link && (i.titulo || i.snippet));
}

function extrairJsonObjeto(texto) {
  const bruto = String(texto || '').trim();
  if (!bruto) return null;
  const semFence = bruto.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
  try {
    return JSON.parse(semFence);
  } catch {
    const m = semFence.match(/\{[\s\S]*\}/);
    if (!m) return null;
    try {
      return JSON.parse(m[0]);
    } catch {
      return null;
    }
  }
}

export function normalizarEnrichmentProfile(bruto = {}, linksFallback = [], nomeConsultado = '') {
  const obj = bruto && typeof bruto === 'object' ? bruto : {};
  const linksBrutos = Array.isArray(obj.linksPublicos) ? obj.linksPublicos : linksFallback;
  const linksPublicos = [...new Set(
    linksBrutos
      .map((l) => String(l || '').trim())
      .filter((l) => /^https?:\/\//i.test(l)),
  )].slice(0, 5);

  const nivelCru = String(obj.nivelConfianca || '').toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
  const nivelConfianca = NIVEIS_CONFIANCA_VALIDOS.has(nivelCru) ? nivelCru : 'baixo';

  return {
    ocupacaoProvavel: linhaSegura(obj.ocupacaoProvavel, 120) || 'Não identificada publicamente',
    empresaOuSetor: linhaSegura(obj.empresaOuSetor, 120) || 'Não identificado',
    linksPublicos,
    nivelConfianca,
    resumoParaCorretor:
      linhaSegura(obj.resumoParaCorretor, 280) ||
      'Sem dados públicos suficientes para traçar perfil profissional com segurança.',
    ...(nomeConsultado ? { nomeConsultado: linhaSegura(nomeConsultado, 120) } : {}),
    enriquecidoEm: new Date().toISOString(),
  };
}

/**
 * Chama o DeepSeek (ou o handler de `api/ai.js` injetado) para sintetizar os
 * snippets públicos em `enrichmentProfile`.
 */
export async function sintetizarSnippetsComDeepSeek({
  nomeCompleto,
  cidade = '',
  resultados = [],
  chamarIA,
  env = ENV_DEFAULT,
  fetchImpl = globalThis.fetch,
} = {}) {
  const linksUnicos = [...new Set(resultados.map((r) => r.link).filter(Boolean))].slice(0, 5);

  if (!resultados.length) {
    return normalizarEnrichmentProfile(
      {
        ocupacaoProvavel: 'Sem registros públicos conclusivos',
        empresaOuSetor: 'Não identificado',
        linksPublicos: [],
        nivelConfianca: 'baixo',
        resumoParaCorretor: `Nenhum perfil público conclusivo encontrado no Google para "${linhaSegura(nomeCompleto, 80)}"${cidade ? ` em ${linhaSegura(cidade, 40)}` : ''}.`,
      },
      [],
      nomeCompleto,
    );
  }

  const listaSnippets = resultados
    .slice(0, 8)
    .map((r, i) => `${i + 1}. Título: ${r.titulo}\n   Link: ${r.link}\n   Snippet: ${r.snippet}`)
    .join('\n\n');

  const systemPrompt = `Você é um analista comercial B2C imobiliário. Sua tarefa é analisar snippets públicos do Google sobre um lead e sintetizar um dossiê comercial curto e prudente para o corretor de imóveis.
REGRAS ESTRITAS:
1. NUNCA invente profissão, empresa ou renda que não estejam explícitos nos snippets.
2. Se houver risco de homônimo (pessoas diferentes com o mesmo nome ou outra cidade), reduza "nivelConfianca" para "baixo" ou "medio" e avise no "resumoParaCorretor".
3. Responda EXCLUSIVAMENTE com um objeto JSON válido (sem markdown) no formato exato:
{"ocupacaoProvavel":"...","empresaOuSetor":"...","linksPublicos":["https://..."],"nivelConfianca":"alto|medio|baixo","resumoParaCorretor":"1 a 2 frases curtas úteis para o corretor abordar o cliente"}`;

  const userPrompt = `Lead: ${linhaSegura(nomeCompleto, 100)}\nCidade de referência: ${linhaSegura(cidade, 60) || 'Não informada'}\n\nResultados públicos encontrados:\n${listaSnippets}`;

  let textoIA = '';

  if (typeof chamarIA === 'function') {
    const resp = await chamarIA({
      provider: 'deepseek',
      fallbackProvider: 'gemini',
      systemPrompt,
      prompt: userPrompt,
      temperature: 0.1,
      maxTokens: 350,
    });
    textoIA = resp?.text || '';
  } else {
    // Chamada direta via chave do servidor (DeepSeek -> fallback Gemini) quando fora do handler HTTP
    const chaveDeepSeek = limparChaveEnv(env?.DEEPSEEK_API_KEY);
    if (chaveDeepSeek && typeof fetchImpl === 'function') {
      const r = await fetchImpl('https://api.deepseek.com/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${chaveDeepSeek}`,
        },
        body: JSON.stringify({
          model: 'deepseek-chat',
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userPrompt },
          ],
          temperature: 0.1,
          max_tokens: 350,
        }),
        signal: AbortSignal.timeout(15000),
      });
      if (r.ok) {
        const j = await r.json().catch(() => ({}));
        textoIA = j?.choices?.[0]?.message?.content || '';
      }
    }
  }

  const parseado = extrairJsonObjeto(textoIA);
  if (parseado) {
    return normalizarEnrichmentProfile(parseado, linksUnicos, nomeCompleto);
  }

  // Fallback determinístico caso o provedor de IA não esteja disponível no momento
  const primeiro = resultados[0];
  return normalizarEnrichmentProfile(
    {
      ocupacaoProvavel: 'Verificar menções públicas',
      empresaOuSetor: primeiro.titulo || 'Não identificado',
      linksPublicos: linksUnicos,
      nivelConfianca: 'baixo',
      resumoParaCorretor: `Menção pública encontrada (${primeiro.titulo}). Validar homônimo antes da abordagem.`,
    },
    linksUnicos,
    nomeCompleto,
  );
}

/**
 * Executa a consulta no Google Custom Search + síntese DeepSeek para um lead.
 * Nunca lança exceção não tratada: retorna `{ ok, enrichmentProfile, motivo? }`.
 */
export async function enriquecerPerfilLeadGoogle({
  nomeCompleto,
  cidade = '',
  polenConfig = null,
  env = ENV_DEFAULT,
  fetchImpl = globalThis.fetch,
  chamarIA = null,
} = {}) {
  if (polenConfig && polenConfig?.recursos?.enriquecimentoGoogle !== true) {
    return { ok: false, ignorado: true, motivo: 'recurso_desativado', enrichmentProfile: null };
  }

  if (!temNomeESobrenome(nomeCompleto)) {
    return { ok: false, ignorado: true, motivo: 'nome_incompleto', enrichmentProfile: null };
  }

  const cred = lerConfigGoogleSearch(env);
  if (!cred.configurado) {
    return {
      ok: false,
      ignorado: true,
      motivo: 'google_search_nao_configurado',
      enrichmentProfile: null,
    };
  }

  if (typeof fetchImpl !== 'function') {
    return { ok: false, ignorado: true, motivo: 'sem_fetch', enrichmentProfile: null };
  }

  try {
    const queries = montarQueriesEnriquecimento(nomeCompleto, cidade);
    const promessas = queries.map((query) =>
      executarQueryGoogle({ query, apiKey: cred.apiKey, cx: cred.cx, fetchImpl }),
    );
    const respostas = await Promise.allSettled(promessas);

    const mapaPorLink = new Map();
    let falhas = 0;
    for (const r of respostas) {
      if (r.status === 'rejected') {
        falhas += 1;
        continue;
      }
      for (const item of r.value || []) {
        if (!mapaPorLink.has(item.link)) {
          mapaPorLink.set(item.link, item);
        }
      }
    }

    if (falhas === queries.length && mapaPorLink.size === 0) {
      return { ok: false, motivo: 'falha_consulta_google', enrichmentProfile: null };
    }

    const resultados = [...mapaPorLink.values()];
    const enrichmentProfile = await sintetizarSnippetsComDeepSeek({
      nomeCompleto,
      cidade,
      resultados,
      chamarIA,
      env,
      fetchImpl,
    });

    return { ok: true, enrichmentProfile, totalResultados: resultados.length };
  } catch (erro) {
    return {
      ok: false,
      motivo: String(erro?.message || erro).slice(0, 160),
      enrichmentProfile: null,
    };
  }
}

/**
 * Dispara o enriquecimento em background (fire-and-forget seguro), salvando o
 * dossiê também em `resumoPolen.dossiePublico`.
 */
export async function executarEnriquecimentoBackground({
  oficinaId,
  leadId,
  leadData = {},
  resumoPolen = null,
  telefone = '',
  polenConfig = null,
  atualizarDocFn,
  criarEventoFn = null,
  chamarIA = null,
  env = ENV_DEFAULT,
  fetchImpl = globalThis.fetch,
} = {}) {
  if (!oficinaId || !leadId || typeof atualizarDocFn !== 'function') {
    return { ok: false, motivo: 'parametros_ausentes' };
  }

  const nomeCompleto = leadData?.nomeCompleto || '';
  const cidade = polenConfig?.imobiliaria?.cidade || '';

  const resultado = await enriquecerPerfilLeadGoogle({
    nomeCompleto,
    cidade,
    polenConfig,
    env,
    fetchImpl,
    chamarIA,
  });

  if (!resultado.ok || !resultado.enrichmentProfile) {
    return resultado;
  }

  const handoffSummaryAtualizado = gerarHandoffSummary({
    leadData,
    telefone,
    polenConfig,
    enrichmentProfile: resultado.enrichmentProfile,
  });
  const resumoPolenAtualizado = {
    ...(resumoPolen && typeof resumoPolen === 'object' ? resumoPolen : {}),
    nomeCompleto:
      resumoPolen?.nomeCompleto ||
      leadData?.nomeCompleto ||
      '',
    objetivo:
      resumoPolen?.objetivo ||
      leadData?.objetivo ||
      '',
    perfil:
      resumoPolen?.perfil ||
      leadData?.perfil ||
      leadData?.mentalidade ||
      '',
    regiao:
      resumoPolen?.regiao ||
      leadData?.bairro ||
      cidade ||
      '',
    resumo:
      resumoPolen?.resumo ||
      handoffSummaryAtualizado,
    dossiePublico: resultado.enrichmentProfile,
  };

  await atualizarDocFn(`oficinas/${oficinaId}/leads_imobi/${leadId}`, {
    enrichmentProfile: resultado.enrichmentProfile,
    handoffSummary: handoffSummaryAtualizado,
    resumoPolen: resumoPolenAtualizado,
  });

  if (typeof criarEventoFn === 'function') {
    await criarEventoFn(`oficinas/${oficinaId}/eventos_lead`, {
      leadId,
      telefone: String(telefone || '').replace(/\D/g, '').slice(0, 20),
      tipo: 'enriquecimento_google',
      canal: 'polen_background',
      descricao: `Dossiê público enriquecido (${resultado.enrichmentProfile.nivelConfianca}): ${resultado.enrichmentProfile.ocupacaoProvavel}`.slice(0, 480),
      autor: 'Pólen Enrichment',
      metadados: {
        nivelConfianca: resultado.enrichmentProfile.nivelConfianca,
        linksEncontrados: resultado.enrichmentProfile.linksPublicos.length,
      },
      criadoEm: new Date(),
    }).catch(() => null);
  }

  return {
    ok: true,
    enrichmentProfile: resultado.enrichmentProfile,
    handoffSummary: handoffSummaryAtualizado,
  };
}
