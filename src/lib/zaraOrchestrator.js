import { LISTA_ZARA_AGENTES, ZARA_AGENTES, ZARA_FALLBACK } from '../config/zaraAgentsConfig.js';
import { executarFallbackZara, REGISTRO_AGENTES_ZARA } from '../agent/zaraAgents.js';

function normalizarTexto(texto) {
  return String(texto ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function resolverImobiliariaId(perfilAutenticado = null, imobiliariaIdExplicita = '') {
  return String(
    perfilAutenticado?.oficinaId ||
      perfilAutenticado?.imobiliariaId ||
      imobiliariaIdExplicita ||
      '',
  ).trim();
}

export function filtrarDadosPorImobiliaria(dadosOperacao = {}, imobiliariaId = '') {
  const alvo = String(imobiliariaId || '').trim();
  const filtrar = (lista) =>
    (Array.isArray(lista) ? lista : []).filter((item) => {
      if (!item || typeof item !== 'object') return false;
      const donos = [item.imobiliariaId, item.oficinaId, item.tenantId]
        .map((valor) => String(valor || '').trim())
        .filter(Boolean);
      return donos.every((dono) => dono === alvo);
    });

  return Object.fromEntries(
    Object.entries(dadosOperacao).map(([chave, lista]) => [chave, filtrar(lista)]),
  );
}

export function classificarIntencaoZara(comando = '', agenteForcado = '') {
  const forcado = String(agenteForcado || '').trim();
  if (Object.prototype.hasOwnProperty.call(ZARA_AGENTES, forcado)) return [forcado];

  const texto = normalizarTexto(comando);
  if (!texto) return [ZARA_FALLBACK.id];

  const pontuacoes = LISTA_ZARA_AGENTES
    .map((agente) => ({
      id: agente.id,
      score: agente.palavrasChave.reduce((score, palavra) => {
        const termo = normalizarTexto(palavra);
        return termo && texto.includes(termo) ? score + (termo.includes(' ') ? 2 : 1) : score;
      }, 0),
    }))
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score);

  if (!pontuacoes.length) return [ZARA_FALLBACK.id];
  const maior = pontuacoes[0].score;
  return pontuacoes
    .filter((item) => item.score >= Math.max(2, maior * 0.6))
    .slice(0, 3)
    .map((item) => item.id);
}

export async function orquestrarZara({
  comando = '',
  agenteForcado = '',
  imobiliariaId = '',
  perfilAutenticado = null,
  dadosOperacao = {},
  contexto = {},
} = {}) {
  const tenantId = resolverImobiliariaId(perfilAutenticado, imobiliariaId);
  const dadosIsolados = filtrarDadosPorImobiliaria(dadosOperacao, tenantId);
  const agentesIds = classificarIntencaoZara(comando, agenteForcado);
  const resultadosPorAgente = await Promise.all(
    agentesIds.map((id) => {
      const agente = REGISTRO_AGENTES_ZARA[id];
      return agente
        ? agente({ comando, dadosOperacao: dadosIsolados, contexto })
        : executarFallbackZara();
    }),
  );
  const principal = resultadosPorAgente[0] || executarFallbackZara();
  const alertas = resultadosPorAgente.flatMap((item) => item.alertas || []);
  return {
    ok: true,
    imobiliariaId: tenantId,
    comando: String(comando || '').trim(),
    delegacaoLabel: `Zara → ${resultadosPorAgente.map((item) => item.agenteNome).join(' + ')}`,
    agentesAcionados: agentesIds,
    resumoExecutivo: resultadosPorAgente.length === 1
      ? principal.resumoExecutivo
      : resultadosPorAgente.map((item) => `• ${item.agenteNome}: ${item.resumoExecutivo}`).join('\n'),
    dadosGrafico: resultadosPorAgente.flatMap((item) => item.dadosGrafico || []),
    tabelaResumo: resultadosPorAgente.flatMap((item) => item.tabelaResumo || []),
    acaoRecomendada: principal.acaoRecomendada || null,
    alertas,
    resultadosPorAgente,
  };
}
