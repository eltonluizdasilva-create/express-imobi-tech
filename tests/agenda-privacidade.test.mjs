/**
 * tests/agenda-privacidade.test.mjs
 * ============================================================================
 * Garante a privacidade da agenda de consultoria (Suporte Especialista):
 *
 *   agenda_consultoria/{docId}               → grade pública (data, horario, status)
 *   agenda_consultoria/{docId}/contato/atual → dado pessoal do cliente
 *
 * Regras verificadas:
 *   • a grade devolve apenas data, horário e status;
 *   • qualquer leitura da grade que traga nome ou WhatsApp é recusada;
 *   • anônimo não lê o contato;
 *   • membro da imobiliária lê o contato da própria imobiliária;
 *   • master da plataforma lê o contato de qualquer imobiliária;
 *   • conta de outra imobiliária não lê o contato;
 *   • a reserva grava o contato primeiro e a grade depois, em lote.
 *
 * Este teste lê os arquivos como texto (sem emulador de Firestore): valida a
 * forma das rules e a ordem das escritas na tela.
 * ============================================================================
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const ler = (relativo) => readFileSync(new URL(`../${relativo}`, import.meta.url), 'utf8');

const REGRAS = ler('firestore.rules');
const TELA = ler('src/components/Especialista.jsx');

/** Extrai `match <caminho> { ... }` respeitando o aninhamento de chaves. */
function extrairBloco(texto, caminho) {
  const abertura = `match ${caminho} {`;
  const inicio = texto.indexOf(abertura);
  assert.notEqual(inicio, -1, `bloco "${caminho}" não encontrado em firestore.rules`);

  let profundidade = 0;
  for (let i = inicio + abertura.length - 1; i < texto.length; i += 1) {
    if (texto[i] === '{') profundidade += 1;
    else if (texto[i] === '}') {
      profundidade -= 1;
      if (profundidade === 0) return texto.slice(inicio, i + 1);
    }
  }
  throw new Error(`bloco "${caminho}" sem fecho`);
}

const BLOCO_AGENDA = extrairBloco(REGRAS, '/agenda_consultoria/{docId}');
const MARCA_CONTATO = 'match /contato/{contatoId}';
const posicaoContato = BLOCO_AGENDA.indexOf(MARCA_CONTATO);

// Grade = tudo até o sub-bloco do contato; contato = do sub-bloco até o fim.
const GRADE = posicaoContato === -1 ? BLOCO_AGENDA : BLOCO_AGENDA.slice(0, posicaoContato);
const CONTATO = posicaoContato === -1 ? '' : BLOCO_AGENDA.slice(posicaoContato);

/** Condição do primeiro `allow read` de um bloco de rules. */

test('a grade pública devolve apenas data, horário e status', () => {
  assert.match(GRADE, /allow read: if true;/, 'a grade continua pública para consulta de horários');

  const listasDeCampos = [...GRADE.matchAll(/hasAll\(\[([^\]]+)\]\)/g)].map((achado) => achado[1]);
  assert.ok(listasDeCampos.length >= 1, 'a escrita da grade precisa declarar a lista de campos');

  for (const lista of listasDeCampos) {
    const campos = lista
      .split(',')
      .map((campo) => campo.trim().replace(/^'|'$/g, ''))
      .filter(Boolean);
    assert.deepEqual(campos, ['data', 'horario', 'status'], `lista inesperada na grade: ${lista}`);
  }
});

test('qualquer leitura da grade que traga nome ou WhatsApp é recusada', () => {
  const proibicoes =
    GRADE.match(/keys\(\)\.hasAny\(\['clienteNome', 'clienteImobiliaria', 'clienteWhatsApp'\]\)/g) || [];
  assert.equal(proibicoes.length, 2, 'criar e alterar a grade precisam proibir os campos de contato');

  assert.doesNotMatch(
    GRADE,
    /hasAll\(\[[^\]]*cliente(Nome|Imobiliaria|WhatsApp)/,
    'nenhum campo pessoal pode ser exigido na grade',
  );
  assert.doesNotMatch(
    condicaoDeLeitura(GRADE),
    /cliente(Nome|Imobiliaria|WhatsApp)/,
    'a leitura pública da grade não pode citar campos do cliente',
  );
});

test('o contato da reserva não é público: anônimo não lê', () => {
  assert.ok(CONTATO, 'a subcoleção privada `contato` precisa existir');
  const leitura = condicaoDeLeitura(CONTATO);
  assert.notEqual(leitura, 'true', 'o contato nunca pode ter leitura pública');
  assert.match(leitura, /^authed\(\)/, 'a leitura do contato começa exigindo sessão autenticada');
});

test('membro da imobiliária lê o contato da própria imobiliária', () => {
  const leitura = condicaoDeLeitura(CONTATO);
  assert.match(leitura, /membroOficina\(resource\.data\.oficinaId\)/);
  assert.match(leitura, /resource\.data\.oficinaId is string/);
});

test('master da plataforma lê o contato de qualquer imobiliária', () => {
  const leitura = condicaoDeLeitura(CONTATO);
  assert.match(leitura, /isAdminPlataforma\(\)/);
});

test('conta de outra imobiliária não lê o contato', () => {
  const leitura = condicaoDeLeitura(CONTATO);
  // Não basta estar logado: a porta é o vínculo com o oficinaId do próprio contato.
  assert.notEqual(leitura, 'authed()');
  assert.doesNotMatch(leitura, /request\.auth\.uid == (docId|contatoId)/);
  assert.match(
    leitura,
    /membroOficina\(/,
    'só o vínculo com a imobiliária do contato (ou master) abre a leitura',
  );
});

test('o contato só é criado por membro da própria imobiliária ou master', () => {
  const criacao = CONTATO.match(/allow create: if ([\s\S]*?);/);
  assert.ok(criacao, 'o contato precisa de `allow create` explícito');
  const condicao = criacao[1].replace(/\s+/g, ' ');

  assert.match(condicao, /membroOficina\(request\.resource\.data\.oficinaId\)/);
  assert.match(condicao, /isAdminPlataforma\(\)/);
  assert.match(condicao, /keys\(\)\.hasAll\(\['oficinaId', 'clienteNome', 'clienteWhatsApp'\]\)/);
  assert.match(CONTATO, /allow update, delete: if isAdminPlataforma\(\);/);
});

test('a reserva grava o contato antes da grade, em lote', () => {
  const inicio = TELA.indexOf('const confirmarReserva');
  const fim = TELA.indexOf('// ── Administrador bloqueia');
  assert.ok(inicio > 0 && fim > inicio, 'não foi possível isolar a reserva em Especialista.jsx');
  const reserva = TELA.slice(inicio, fim);

  assert.match(reserva, /runTransaction\(db, async \(tx\)/, 'as duas escritas precisam ser atômicas');

  const posicaoContato = reserva.indexOf("tx.set(doc(db, COLECAO, docId, 'contato', 'atual')");
  const posicaoGrade = reserva.indexOf('tx.set(referenciaGrade');
  assert.ok(posicaoContato > 0, 'a reserva precisa gravar o contato');
  assert.ok(posicaoGrade > 0, 'a reserva precisa gravar a grade');
  assert.ok(
    posicaoContato < posicaoGrade,
    'o contato tem de ser gravado antes da grade (contato primeiro, grade depois)',
  );
});

test('a grade gravada pela tela não leva nome, imobiliária nem WhatsApp', () => {
  const inicio = TELA.indexOf('tx.set(referenciaGrade');
  const fim = TELA.indexOf('});', inicio);
  assert.ok(inicio > 0 && fim > inicio, 'não foi possível isolar a escrita da grade');
  const objetoGrade = TELA.slice(inicio, fim);

  assert.doesNotMatch(objetoGrade, /cliente(Nome|Imobiliaria|WhatsApp)/);
  assert.match(objetoGrade, /data: selectedDate/);
  assert.match(objetoGrade, /status: 'ocupado'/);
});

test('a tela lê a grade sem puxar a subcoleção de contato', () => {
  assert.doesNotMatch(TELA, /collection\(db, COLECAO,/, 'a grade é lida na coleção raiz, sem subcoleções');
  assert.doesNotMatch(TELA, /collectionGroup\(/);

  const consultas = TELA.match(/query\(collection\(db, COLECAO\)[^)]*\)/g) || [];
  assert.equal(consultas.length, 1, 'deve existir uma única consulta à grade pública');
});

test('quem não tem conta vê o convite de criar conta, não o de entrar', () => {
  assert.match(TELA, /Crie sua conta para reservar este horário\./);
  assert.doesNotMatch(TELA, /Entre na conta da sua imobiliária/);
});

test('o convite de reserva leva ao cadastro existente, sem fluxo novo', () => {
  const inicio = TELA.indexOf('{/* ─── Modal de reserva');
  assert.ok(inicio > 0, 'não foi possível isolar o modal de reserva em Especialista.jsx');
  const modal = TELA.slice(inicio);

  assert.match(modal, /href="\/cadastro"/, 'o botão do modal precisa levar ao cadastro existente');
  assert.match(modal, /Criar conta grátis/, 'o botão precisa dizer o que faz');
  assert.match(modal, /oficinaDaReserva \? \(/, 'com conta, o modal mostra o botão de confirmar reserva');
  assert.doesNotMatch(TELA, /import\s+\w*Cadastro/, 'a tela não cria fluxo de cadastro próprio');
});

function condicaoDeLeitura(bloco) {
  const achado = bloco.match(/allow read: if ([\s\S]*?);/);
  assert.ok(achado, 'o bloco precisa declarar `allow read` explícito');
  return achado[1].replace(/\s+/g, ' ').trim();
}
