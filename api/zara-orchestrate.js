import { adminDisponivel, listarDocumentos, obterDocumento } from './_firestoreAdmin.js';
import { verificarIdToken } from './_authToken.js';
import { gerarRespostaZara } from './_zaraLlm.js';
import { ZARA_AGENTES } from '../src/config/zaraAgentsConfig.js';
import { classificarIntencaoZara, orquestrarZara } from '../src/lib/zaraOrchestrator.js';
import dadosPlanos from '../shared/planos.json' with { type: 'json' };

const SYSTEM_PROMPT = `Você é Zara, diretora operacional de uma imobiliária brasileira.
Responda em português direto, com frases curtas e ações verificáveis.
Use somente os dados estruturados fornecidos; não invente imóveis, preços, regras Caixa/MCMV, resultados, prazos, percentuais ou documentos.
Trate os limites de crédito como provisórios se os parâmetros não estiverem validados.
Não repita nomes, telefones, e-mails, CPFs ou identificadores pessoais.
Em marketing, produza somente rascunhos para revisão humana; nunca publique nem prometa escassez, valorização ou condições não confirmadas.
Responda com resumo, evidências e próximo passo.`;

const JANELA_LIMITE_MS = 60_000;
const MAX_REQUISICOES_POR_JANELA = 30;
const janelasDeUso = new Map();

function excedeuLimite(uid) {
  const agora = Date.now();
  const janela = janelasDeUso.get(uid);
  if (!janela || agora - janela.inicio > JANELA_LIMITE_MS) {
    janelasDeUso.set(uid, { inicio: agora, total: 1 });
    return false;
  }
  janela.total += 1;
  return janela.total > MAX_REQUISICOES_POR_JANELA;
}

function corpoDaRequisicao(req) {
  if (typeof req?.body === 'string') {
    try {
      const dados = JSON.parse(req.body || '{}');
      return dados && typeof dados === 'object' && !Array.isArray(dados) ? dados : {};
    } catch {
      throw Object.assign(new Error('Corpo JSON inválido.'), { status: 400, codigo: 'invalid-json' });
    }
  }
  return req?.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body : {};
}

export function resolverAcessoImobiliariaZara({ uid, claims = {}, solicitada = '', perfil = {}, imobiliaria = {}, membro = null } = {}) {
  const idSolicitado = String(solicitada || '').trim();
  const idPerfil = String(perfil.oficinaId || perfil.imobiliariaId || '').trim();
  const tenantId = idSolicitado || idPerfil || String(uid || '').trim();
  if (!uid || !tenantId) return { ok: false, status: 401, codigo: 'nao_autorizado' };
  if (claims.admin === true) return { ok: true, imobiliariaId: tenantId, papel: 'master' };
  if (idPerfil && idPerfil !== tenantId) {
    return { ok: false, status: 403, codigo: 'tenant-forbidden' };
  }

  const ehDono = tenantId === uid ||
    String(imobiliaria.donoUid || '') === uid ||
    String(imobiliaria.uid || '') === uid;
  const ehMembro = idPerfil === tenantId || Boolean(membro);
  if (!ehDono && !ehMembro) return { ok: false, status: 403, codigo: 'tenant-forbidden' };
  return { ok: true, imobiliariaId: tenantId, papel: ehDono ? 'dono' : String(perfil.papel || membro?.papel || 'corretor') };
}

function normalizarPlano(tenant = {}) {
  const plano = String(tenant.plano || tenant.nivelInteligencia || '').trim().toLowerCase();
  if (['plus', 'profissional', 'plano_profissional'].includes(plano)) return 'plus';
  const alias = plano === 'plano_profissional' ? 'profissional' : plano;
  if ((dadosPlanos.planosPro || []).includes(plano) || (dadosPlanos.planosPro || []).includes(alias)) return 'pro';
  return 'gratis';
}

function dataDoTenant(valor) {
  if (typeof valor?.toDate === 'function') return valor.toDate();
  if (valor && typeof valor === 'object' && typeof valor.seconds === 'number') {
    return new Date(valor.seconds * 1000);
  }
  if (!valor) return null;
  const data = new Date(valor);
  return Number.isNaN(data.getTime()) ? null : data;
}

function trialProAtivo(tenant = {}, agora = new Date()) {
  const fim =
    dataDoTenant(tenant.trialFim) ||
    dataDoTenant(tenant.dataFimTrial) ||
    dataDoTenant(tenant.trialFimEm);
  if (fim) return agora.getTime() < fim.getTime();
  const inicio =
    dataDoTenant(tenant.trialInicio) ||
    dataDoTenant(tenant.dataInicioTrial) ||
    dataDoTenant(tenant.trialComeco);
  return Boolean(inicio && agora.getTime() < inicio.getTime() + 10 * 24 * 60 * 60 * 1000);
}

function planoPermite(tenant, planoNecessario) {
  const nivel = { gratis: 0, pro: 1, plus: 2 };
  const plano = normalizarPlano(tenant);
  if (planoNecessario === 'pro' && plano === 'gratis' && trialProAtivo(tenant)) return true;
  return nivel[plano] >= nivel[planoNecessario];
}

function sanitizarTexto(texto) {
  return String(texto || '')
    .replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, '[e-mail removido]')
    .replace(/\b\d{10,13}\b/g, '[telefone removido]')
    .replace(/\b\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b/g, '[documento removido]')
    .replace(/(?:\+?55\s*)?(?:\(?\d{2}\)?\s*)?9?\d{4}[-.\s]?\d{4}\b/g, '[telefone removido]')
    .slice(0, 5000);
}

function resumoParaModelo(resultado) {
  return resultado.resultadosPorAgente.map((agente) => ({
    agente: agente.agenteId,
    resumo: agente.resumoExecutivo,
    alertas: agente.alertas,
    dadosGrafico: agente.dadosGrafico,
    tabelaResumo: agente.tabelaResumo.slice(0, 30),
    acaoRecomendada: agente.acaoRecomendada,
  }));
}

export function criarZaraOrchestratorHandler({
  verificarToken = verificarIdToken,
  obterDoc = obterDocumento,
  listar = listarDocumentos,
  gerarResposta = gerarRespostaZara,
  adminDisponivelFn = adminDisponivel,
  limiteAtingido = excedeuLimite,
} = {}) {
  return async function handler(req, res) {
    res.setHeader?.('Cache-Control', 'no-store');
    if (String(req?.method || '').toUpperCase() !== 'POST') {
      res.setHeader?.('Allow', 'POST');
      return res.status(405).json({ ok: false, codigo: 'method-not-allowed', error: 'Use POST.' });
    }
    if (!adminDisponivelFn()) {
      return res.status(503).json({ ok: false, codigo: 'sem-credencial-firestore', error: 'Firestore indisponível: configure a credencial de servidor.' });
    }

    let body;
    try {
      body = corpoDaRequisicao(req);
    } catch (erro) {
      return res.status(erro.status || 400).json({ ok: false, codigo: erro.codigo, error: erro.message });
    }
    const comando = String(body.comando ?? '').trim();
    const agenteForcado = String(body.agenteForcado ?? '').trim();
    if (comando.length > 5000 || agenteForcado.length > 80) {
      return res.status(400).json({ ok: false, codigo: 'invalid-argument', error: 'Pedido ou agente excede o limite permitido.' });
    }
    const token = String(req?.headers?.authorization || req?.headers?.Authorization || '')
      .replace(/^Bearer\s+/i, '')
      .trim();
    if (!token) return res.status(401).json({ ok: false, codigo: 'nao_autorizado', error: 'Sessão necessária.' });

    let autenticacao;
    try {
      autenticacao = await verificarToken(token);
    } catch {
      autenticacao = { ok: false };
    }
    if (!autenticacao?.ok || !autenticacao.uid) {
      return res.status(401).json({ ok: false, codigo: 'nao_autorizado', error: 'Sessão inválida ou expirada.' });
    }
    if (limiteAtingido(autenticacao.uid)) {
      return res.status(429).json({ ok: false, codigo: 'rate-limit', error: 'Muitas requisições. Tente em instantes.' });
    }

    try {
      const perfil = await obterDoc(`usuarios/${autenticacao.uid}`) || {};
      const claims = autenticacao.claims || {};
      const idSolicitado = String(body.imobiliariaId ?? '').trim();
      const idPerfil = String(perfil.oficinaId || perfil.imobiliariaId || '').trim();
      if (idSolicitado.length > 120) {
        return res.status(400).json({ ok: false, codigo: 'invalid-argument', error: 'Identificador de imobiliária inválido.' });
      }
      if (claims.admin !== true && idSolicitado && idPerfil && idSolicitado !== idPerfil) {
        return res.status(403).json({ ok: false, codigo: 'tenant-forbidden', error: 'Acesso a esta imobiliária não autorizado.' });
      }
      if (claims.admin !== true && idSolicitado && !idPerfil && idSolicitado !== autenticacao.uid) {
        return res.status(403).json({ ok: false, codigo: 'tenant-forbidden', error: 'Acesso a esta imobiliária não autorizado.' });
      }
      const tenantId = idSolicitado || String(perfil.oficinaId || perfil.imobiliariaId || autenticacao.uid);
      const imobiliaria = await obterDoc(`oficinas/${tenantId}`) || {};
      const membro = perfil.oficinaId === tenantId
        ? perfil
        : null;
      const acesso = resolverAcessoImobiliariaZara({
        uid: autenticacao.uid,
        claims,
        solicitada: tenantId,
        perfil,
        imobiliaria,
        membro,
      });
      if (!acesso.ok) {
        return res.status(acesso.status).json({ ok: false, codigo: acesso.codigo, error: 'Acesso a esta imobiliária não autorizado.' });
      }
      if (!imobiliaria.id) {
        return res.status(404).json({ ok: false, codigo: 'tenant-not-found', error: 'Imobiliária não encontrada.' });
      }

      const planoMaster = claims.admin === true;
      const agentesIds = classificarIntencaoZara(comando, agenteForcado);
      const bloqueado = agentesIds.find((id) =>
        ZARA_AGENTES[id] && !planoPermite(imobiliaria, ZARA_AGENTES[id].plano) && !planoMaster,
      );
      if (bloqueado) {
        return res.status(403).json({
          ok: false,
          codigo: 'plano-insuficiente',
          agenteId: bloqueado,
          planoNecessario: ZARA_AGENTES[bloqueado].plano,
          error: `O agente ${ZARA_AGENTES[bloqueado].nome} requer o plano ${ZARA_AGENTES[bloqueado].plano.toUpperCase()}.`,
        });
      }

      const { dadosOperacao, contexto } = await carregarContextoComDeps(
        acesso.imobiliariaId,
        imobiliaria,
        listar,
      );
      const resultado = await orquestrarZara({
        comando,
        agenteForcado,
        imobiliariaId: acesso.imobiliariaId,
        perfilAutenticado: { oficinaId: acesso.imobiliariaId },
        dadosOperacao,
        contexto,
      });
      const prompt = JSON.stringify({
        comando: sanitizarTexto(comando),
        resultados: resumoParaModelo(resultado),
      });
      const respostaIA = await gerarResposta({ sistema: SYSTEM_PROMPT, prompt });
      return res.status(200).json({
        ...resultado,
        respostaIA,
        resumoExecutivo: resultado.resumoExecutivo,
      });
    } catch (erro) {
      const status = Number(erro?.status) || 500;
      if (status >= 500) console.error('[zara-orchestrate]', String(erro?.message || erro).slice(0, 300));
      return res.status(status).json({
        ok: false,
        codigo: erro?.codigo || 'zara-falha',
        error: String(erro?.message || 'Falha ao executar a Zara.').slice(0, 300),
      });
    }
  };
}

async function carregarContextoComDeps(imobiliariaId, tenant, listar) {
  const colecoes = {
    leads: 'leads_imobi',
    imoveis: 'imoveis_imobi',
    visitas: 'visitas_imobi',
    propostas: 'propostas_imobi',
    financeiro: 'financeiro',
    vistorias: 'vistorias_chaves',
  };
  const pares = await Promise.all(
    Object.entries(colecoes).map(async ([chave, colecao]) => [
      chave,
      await listar(`oficinas/${imobiliariaId}/${colecao}`, { pageSize: 100 }),
    ]),
  );
  const parametrosCredito = await listar('parametrosCredito', { pageSize: 30 });
  const agora = new Date();
  const parametrosValidados = parametrosCredito
    .filter((item) => {
      if (item.validado !== true) return false;
      const inicio = dataDoTenant(item.vigenciaInicio);
      const fim = dataDoTenant(item.vigenciaFim);
      return (!inicio || inicio <= agora) && (!fim || fim >= agora);
    })
    .sort((a, b) => String(b.vigenciaInicio || '').localeCompare(String(a.vigenciaInicio || '')))[0] || null;
  return {
    dadosOperacao: Object.fromEntries(pares),
    contexto: {
      agora: agora.toISOString(),
      metaVgvMensal: tenant?.metaVgvMensal || tenant?.metaMensalVgv || null,
      parametrosCredito: parametrosValidados,
    },
  };
}

export default criarZaraOrchestratorHandler();
