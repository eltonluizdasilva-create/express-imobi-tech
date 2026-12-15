import test from 'node:test';
import assert from 'node:assert/strict';
import { LISTA_ZARA_AGENTES, ZARA_AGENTES, ZARA_ATALHOS_1_CLIQUE } from '../src/config/zaraAgentsConfig.js';
import {
  classificarIntencaoZara,
  filtrarDadosPorImobiliaria,
  orquestrarZara,
} from '../src/lib/zaraOrchestrator.js';
import { criarZaraOrchestratorHandler } from '../api/zara-orchestrate.js';
import { criarZaraRateLimiter } from '../api/_zaraRateLimit.js';

const AGORA = '2026-12-14T12:00:00.000Z';
const DADOS = {
  imoveis: [
    { id: 'im-1', oficinaId: 'imob-a', status: 'Ativo', bairro: 'Centro', tipo: 'Apartamento', valorVenda: 300000, areaUtil: 75, diasParado: 41 },
    { id: 'im-2', oficinaId: 'imob-a', status: 'Disponível', bairro: 'Centro', tipo: 'Apartamento', valorVenda: 360000, areaUtil: 80, diasParado: 12 },
    { id: 'im-invasor', oficinaId: 'imob-b', status: 'Ativo', bairro: 'Outro', tipo: 'Casa', valorVenda: 999999, areaUtil: 100 },
    { id: 'im-tenant-invasor', oficinaId: 'imob-a', tenantId: 'imob-b', status: 'Ativo', bairro: 'Outro', tipo: 'Casa', valorVenda: 999999, areaUtil: 100 },
  ],
  leads: [
    { oficinaId: 'imob-a', rendaTitular: 4000, rendaConjuge: 2000, nome: 'Dado Privado', telefone: '34999123456' },
  ],
  visitas: [{ oficinaId: 'imob-a', status: 'agendada' }],
  propostas: [
    { oficinaId: 'imob-a', status: 'Fechado', valorVenda: 500000, percentualComissao: 6, splitImobiliaria: 50, splitCaptador: 25, splitVendedor: 25, dataCompra: '2025-12-14' },
  ],
  repasses: [{ oficinaId: 'imob-a', status: 'pendente', valor: 12000 }],
  vistorias: [{ oficinaId: 'imob-a', status: 'pendente' }],
  posVenda: [],
};

const CONTEXTO = {
  agora: AGORA,
  metaVgvMensal: 1000000,
  parametrosCredito: {
    validado: true,
    vigenciaInicio: '2026-11-01',
    fonte: 'parametrosCredito/teste',
    mcmv: { faixa1Renda: 3200, faixa2Renda: 5000, faixa3Renda: 9600, subsidioMax: 55000 },
  },
};

test('o filtro de contexto rejeita registros marcados com outro tenant', () => {
  const filtrados = filtrarDadosPorImobiliaria(DADOS, 'imob-a');
  assert.equal(filtrados.imoveis.length, 2);
  assert.equal(filtrados.imoveis.some((item) => item.id === 'im-invasor'), false);
  assert.equal(filtrados.imoveis.some((item) => item.id === 'im-tenant-invasor'), false);
});

test('a configuração contém os cinco agentes e cinco atalhos rápidos', () => {
  assert.deepEqual(Object.keys(ZARA_AGENTES), [
    'captacao_imobi',
    'juridico_imobi',
    'comissoes_vgv',
    'pos_venda_imobi',
    'trafego_criativos',
  ]);
  assert.equal(LISTA_ZARA_AGENTES.length, 5);
  assert.equal(ZARA_ATALHOS_1_CLIQUE.length, 5);
});

test('o roteador identifica cada especialidade por intenção', () => {
  const casos = [
    ['Compare valor por m² no bairro e captação exclusiva', 'captacao_imobi'],
    ['Checklist jurídico de matrícula, certidões, MCMV, Caixa e FGTS', 'juridico_imobi'],
    ['Projete VGV, comissões, split e repasses da construtora', 'comissoes_vgv'],
    ['Pós-venda, vistoria, entrega de chaves e aniversário de escritura', 'pos_venda_imobi'],
    ['Crie copys para Meta Ads e Instagram de um lançamento local', 'trafego_criativos'],
  ];
  for (const [comando, esperado] of casos) {
    assert.equal(classificarIntencaoZara(comando)[0], esperado);
  }
});

test('cada agente executa e devolve resposta estruturada com os dados do tenant', async () => {
  for (const agente of LISTA_ZARA_AGENTES) {
    const resposta = await orquestrarZara({
      comando: agente.comando,
      agenteForcado: agente.id,
      imobiliariaId: 'imob-a',
      dadosOperacao: DADOS,
      contexto: CONTEXTO,
    });
    assert.equal(resposta.ok, true);
    assert.equal(resposta.imobiliariaId, 'imob-a');
    assert.deepEqual(resposta.agentesAcionados, [agente.id]);
    assert.ok(resposta.resumoExecutivo.length > 10);
    assert.ok(Array.isArray(resposta.tabelaResumo));
    assert.ok(Array.isArray(resposta.dadosGrafico));
    assert.equal(JSON.stringify(resposta).includes('im-invasor'), false);
    assert.equal(JSON.stringify(resposta).includes('Dado Privado'), false);
  }
});

test('captação calcula comparáveis e destaca estoque estritamente acima de 40 dias', async () => {
  const resposta = await orquestrarZara({
    agenteForcado: 'captacao_imobi',
    imobiliariaId: 'imob-a',
    dadosOperacao: DADOS,
    contexto: CONTEXTO,
  });
  assert.equal(resposta.tabelaResumo[0].valorMedioM2, 4250);
  assert.equal(resposta.tabelaResumo.filter((item) => item.tipo === 'Estoque parado').length, 1);
});

test('jurídico mostra checklist, parâmetros validados e composição agregada de renda', async () => {
  const resposta = await orquestrarZara({
    agenteForcado: 'juridico_imobi',
    imobiliariaId: 'imob-a',
    dadosOperacao: DADOS,
    contexto: CONTEXTO,
  });
  assert.ok(resposta.tabelaResumo.some((item) => item.verificacao?.includes('Matrícula')));
  assert.ok(resposta.tabelaResumo.some((item) => item.etapa === 'MCMV' && item.tetoFaixa2 === 5000));
  assert.ok(resposta.tabelaResumo.some((item) => item.rendaTotalAgregada === 6000));
});

test('jurídico mantém a composição de renda separada por lead e não soma famílias diferentes', async () => {
  const resposta = await orquestrarZara({
    agenteForcado: 'juridico_imobi',
    imobiliariaId: 'imob-a',
    dadosOperacao: {
      leads: [
        ...DADOS.leads,
        { oficinaId: 'imob-a', rendaTitular: 7000, rendaConjuge: 3000, nome: 'Outro Cliente' },
      ],
    },
    contexto: CONTEXTO,
  });
  const rendas = resposta.tabelaResumo
    .filter((item) => item.etapa === 'Renda familiar')
    .map((item) => item.rendaTotalAgregada);
  assert.deepEqual(rendas, [6000, 10000]);
  assert.equal(JSON.stringify(resposta).includes('Outro Cliente'), false);
  assert.equal(rendas.includes(16000), false);
});

test('jurídico não usa parâmetros de crédito com vigência futura', async () => {
  const resposta = await orquestrarZara({
    agenteForcado: 'juridico_imobi',
    imobiliariaId: 'imob-a',
    dadosOperacao: {},
    contexto: {
      ...CONTEXTO,
      parametrosCredito: {
        ...CONTEXTO.parametrosCredito,
        vigenciaInicio: '2027-01-01',
      },
    },
  });
  assert.equal(resposta.tabelaResumo.some((item) => item.etapa === 'MCMV'), false);
  assert.ok(resposta.alertas.some((item) => item.includes('não foram confirmados')));
});

test('financeiro calcula VGV/comissão sem presumir split e aponta repasse/meta', async () => {
  const resposta = await orquestrarZara({
    agenteForcado: 'comissoes_vgv',
    imobiliariaId: 'imob-a',
    dadosOperacao: DADOS,
    contexto: CONTEXTO,
  });
  assert.ok(resposta.resumoExecutivo.includes('R$ 500.000'));
  assert.ok(resposta.resumoExecutivo.includes('R$ 30.000'));
  assert.ok(resposta.alertas.some((item) => item.includes('repasse')));
  assert.ok(resposta.tabelaResumo.some((item) => item.indicador === 'Atingimento da meta'));
});

test('pós-venda e growth produzem marcos, checklist e rascunhos não publicados', async () => {
  const posVenda = await orquestrarZara({
    agenteForcado: 'pos_venda_imobi',
    imobiliariaId: 'imob-a',
    dadosOperacao: DADOS,
    contexto: CONTEXTO,
  });
  assert.ok(posVenda.tabelaResumo.some((item) => item.tipo === 'Marco de relacionamento'));
  assert.ok(posVenda.tabelaResumo.some((item) => item.tipo === 'Entrega de chaves'));

  const growth = await orquestrarZara({
    agenteForcado: 'trafego_criativos',
    imobiliariaId: 'imob-a',
    dadosOperacao: DADOS,
    contexto: CONTEXTO,
  });
  assert.ok(growth.tabelaResumo.some((item) => item.canal === 'Meta Ads / Instagram'));
  assert.ok(growth.alertas.some((item) => item.includes('revisão humana')));
});

test('intenção sem correspondência retorna fallback explícito e executável', async () => {
  const resposta = await orquestrarZara({
    comando: 'Preciso de ajuda com uma tarefa fora dessas especialidades',
    imobiliariaId: 'imob-a',
    dadosOperacao: DADOS,
  });
  assert.deepEqual(resposta.agentesAcionados, ['fallback']);
  assert.match(resposta.resumoExecutivo, /Não identifiquei uma especialidade/);
  assert.equal(resposta.resultadosPorAgente[0].agenteId, 'fallback');
});

test('o handler exige autenticação, isola o tenant e chama o LLM sem dados pessoais', async () => {
  const caminhosLidos = [];
  let promptEnviado = '';
  const handler = criarZaraOrchestratorHandler({
    adminDisponivelFn: () => true,
    limiteAtingido: async () => false,
    verificarToken: async () => ({ ok: true, uid: 'uid-a', claims: {} }),
    obterDoc: async (caminho) => {
      caminhosLidos.push(caminho);
      if (caminho === 'usuarios/uid-a') return { oficinaId: 'imob-a' };
      if (caminho === 'oficinas/imob-a') return { id: 'imob-a', donoUid: 'uid-a', plano: 'plus' };
      return null;
    },
    listar: async (caminho) => {
      if (caminho === 'parametrosCredito') return [];
      const colecao = caminho.split('/').pop();
      return DADOS[{
        leads_imobi: 'leads',
        imoveis_imobi: 'imoveis',
        visitas_imobi: 'visitas',
        propostas_imobi: 'propostas',
        financeiro: 'financeiro',
        vistorias_chaves: 'vistorias',
      }[colecao]] || [];
    },
    gerarResposta: async ({ prompt }) => {
      promptEnviado = prompt;
      return { provedor: 'fake', modelo: 'fake-model', texto: 'Resumo validado.' };
    },
  });
  const response = {
    statusCode: 0,
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; },
  };
  await handler({
    method: 'POST',
    headers: { authorization: 'Bearer test-token' },
    body: { imobiliariaId: 'imob-a', agenteForcado: 'captacao_imobi', comando: 'Telefone 34999912345' },
  }, response);
  assert.equal(response.statusCode, 200);
  assert.equal(response.body.respostaIA.texto, 'Resumo validado.');
  assert.ok(promptEnviado.includes('[telefone removido]'));
  assert.equal(promptEnviado.includes('34999912345'), false);
  assert.equal(promptEnviado.includes('Dado Privado'), false);
  assert.ok(caminhosLidos.every((caminho) => !caminho.includes('imob-b')));
});

test('o handler bloqueia cross-tenant antes de ler o documento da outra imobiliária', async () => {
  const caminhosLidos = [];
  const handler = criarZaraOrchestratorHandler({
    adminDisponivelFn: () => true,
    verificarToken: async () => ({ ok: true, uid: 'uid-a', claims: {} }),
    obterDoc: async (caminho) => {
      caminhosLidos.push(caminho);
      if (caminho === 'usuarios/uid-a') return { oficinaId: 'imob-a' };
      return { id: caminho.split('/')[1] };
    },
    listar: async () => {
      throw new Error('não deve ler coleção');
    },
  });
  const response = {
    statusCode: 0,
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; },
  };
  await handler({
    method: 'POST',
    headers: { authorization: 'Bearer test-token' },
    body: { imobiliariaId: 'imob-b', agenteForcado: 'captacao_imobi' },
  }, response);
  assert.equal(response.statusCode, 403);
  assert.deepEqual(caminhosLidos, ['usuarios/uid-a']);
});

test('o trial vigente libera somente agentes PRO e o limite reduz abuso de chamadas', async () => {
  const makeHandler = (limiteAtingido = () => false) => criarZaraOrchestratorHandler({
    adminDisponivelFn: () => true,
    limiteAtingido,
    verificarToken: async () => ({ ok: true, uid: 'uid-trial', claims: {} }),
    obterDoc: async (caminho) => {
      if (caminho === 'usuarios/uid-trial') return { oficinaId: 'imob-trial' };
      return {
        id: 'imob-trial',
        donoUid: 'uid-trial',
        plano: 'gratis',
        trialFim: new Date(Date.now() + 60_000).toISOString(),
      };
    },
    listar: async () => [],
    gerarResposta: async () => ({ texto: 'ok' }),
  });
  const chamar = async (handler, agenteForcado) => {
    const response = {
      statusCode: 0,
      status(code) { this.statusCode = code; return this; },
      json(body) { this.body = body; return this; },
    };
    await handler({
      method: 'POST',
      headers: { authorization: 'Bearer token' },
      body: { agenteForcado },
    }, response);
    return response;
  };

  assert.equal((await chamar(makeHandler(), 'captacao_imobi')).statusCode, 200);
  const plusBloqueado = await chamar(makeHandler(), 'juridico_imobi');
  assert.equal(plusBloqueado.statusCode, 403);
  assert.equal((await chamar(makeHandler(() => true), 'captacao_imobi')).statusCode, 429);
});

test('o limite da Zara é atômico por tenant/usuário e expira após a janela', async () => {
  const documentos = new Map();
  const firestore = {
    doc: (path) => ({ path }),
    async runTransaction(executar) {
      const escritas = [];
      const tx = {
        async get(ref) {
          const dados = documentos.get(ref.path);
          return { exists: Boolean(dados), data: () => dados };
        },
        set(ref, dados) { escritas.push({ ref, dados, merge: false }); },
        update(ref, dados) { escritas.push({ ref, dados, merge: true }); },
      };
      const resultado = await executar(tx);
      for (const { ref, dados, merge } of escritas) {
        documentos.set(ref.path, merge ? { ...documentos.get(ref.path), ...dados } : dados);
      }
      return resultado;
    },
  };
  let agora = 1_000_000;
  const limite = criarZaraRateLimiter({ firestore, agora: () => agora, maximo: 2, janelaMs: 1000 });

  assert.equal(await limite('imob-a', 'uid-a'), false);
  assert.equal(await limite('imob-a', 'uid-a'), false);
  assert.equal(await limite('imob-a', 'uid-a'), true);
  assert.equal(await limite('imob-b', 'uid-a'), false);
  agora += 1000;
  assert.equal(await limite('imob-a', 'uid-a'), false);
});
