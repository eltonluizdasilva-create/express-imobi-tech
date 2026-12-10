/**
 * tests/emulador/agenda-rules-transicao.test.mjs
 * ============================================================================
 * Prova do CONJUNTO DE TRANSIÇÃO (`firestore.rules.transicao`) no EMULADOR.
 *
 * A janela de deploy da D-23.38 tem duas gerações de app convivendo:
 *   • app ANTIGO → grava `clienteNome`/`clienteImobiliaria`/`clienteWhatsApp`
 *                  direto na grade `agenda_consultoria/{docId}`
 *   • app NOVO   → grava o contato em `.../contato/atual` e a grade limpa
 * O conjunto de transição aceita as duas escritas; o final (`firestore.rules`)
 * só aceita a segunda. Aqui garantimos que a transição NÃO quebra nenhuma das
 * duas e que o `contato` já nasce fechado (anônimo e outra imobiliária não leem).
 *
 * Como correr (o emulador tem de estar no ar):
 *   firebase emulators:exec --only firestore --project demo-express-vazamento ^
 *     "node --test tests/emulador/agenda-rules-transicao.test.mjs"
 *
 * Fora de `tests/*.test.mjs` de propósito: a suíte normal (240 testes) não
 * depende de emulador nem de Java.
 *
 * ⚠️  Correr SOZINHO: `initializeTestEnvironment` carrega o ruleset no emulador
 * do projeto, e o último a carregar passa a valer para todos os clientes. Rodar
 * junto com `agenda-rules.test.mjs` (conjunto final) produz falhas falsas dos
 * dois lados — a transição aceita PII, o final recusa.
 * ============================================================================
 */
import test, { after, before, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  initializeTestEnvironment,
  assertFails,
  assertSucceeds,
} from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc, updateDoc, serverTimestamp, runTransaction } from 'firebase/firestore';

const PROJETO = 'demo-express-vazamento';
const HOST = process.env.FIRESTORE_EMULATOR_HOST?.split(':')[0] || '127.0.0.1';
const PORTA = Number(process.env.FIRESTORE_EMULATOR_HOST?.split(':')[1] || 8080);

const DATA = '2026-12-16';
const GRADE_ANTIGA = `agenda_consultoria/${DATA}_20:30`; // ocupada com PII (app antigo)
const GRADE_LIVRE = `agenda_consultoria/${DATA}_21:00`; // livre, esperando reserva
const CONTATO_ANTIGO = `${GRADE_ANTIGA}/contato/atual`;

const IMOB_A = 'imob-alpha';
const IMOB_B = 'imob-beta';
const UID_A = 'uid-corretor-alpha';
const UID_B = 'uid-corretor-beta';
const UID_MASTER = 'uid-master-plataforma';
/** Conta comum sem claim `admin`: não pode herdar poder de master. */
const UID_SEM_CLAIM = 'uid-corretor-sem-claim';

/**
 * Subcoleção usada para provar a D-23.42: `oficinas/{oid}/leads/{leadId}` tem
 * `read, update, delete` guardados SÓ por `membroOficina(oid)` — sem atalho
 * próprio para admin —, então ela isola a linha `isAdminPlataforma() ||`.
 */
const LEAD_A = 'lead-alpha';
const LEAD_B = 'lead-beta';

/** Payload exato do app antigo (Especialista.jsx em HEAD). */
const reservaAntiga = (horario) => ({
  data: DATA,
  horario,
  status: 'ocupado',
  clienteNome: 'Ana Souza',
  clienteImobiliaria: 'Imobiliária Alpha',
  clienteWhatsApp: '5534999999999',
  criadoEm: serverTimestamp(),
});

const CONTATO_DA_RESERVA = {
  oficinaId: IMOB_A,
  clienteNome: 'Ana Souza',
  clienteImobiliaria: 'Imobiliária Alpha',
  clienteWhatsApp: '5534999999999',
};

let ambiente;

const firestoreDe = (contexto) => contexto.firestore();

before(async () => {
  ambiente = await initializeTestEnvironment({
    projectId: PROJETO,
    firestore: {
      host: HOST,
      port: PORTA,
      rules: readFileSync(new URL('../../firestore.rules.transicao', import.meta.url), 'utf8'),
    },
  });
});

after(async () => {
  await ambiente?.cleanup();
});

beforeEach(async () => {
  await ambiente.clearFirestore();
  // Semeadura com as rules desligadas: vínculos de usuário, uma reserva antiga
  // (com PII na grade e o contato já migrado) e um horário livre.
  await ambiente.withSecurityRulesDisabled(async (contexto) => {
    const db = firestoreDe(contexto);
    await setDoc(doc(db, 'usuarios', UID_A), { oficinaId: IMOB_A, papel: 'corretor' });
    await setDoc(doc(db, 'usuarios', UID_B), { oficinaId: IMOB_B, papel: 'corretor' });
    await setDoc(doc(db, 'usuarios', UID_SEM_CLAIM), { oficinaId: IMOB_B, papel: 'corretor' });
    // Leads: dado de tenant que depende de membroOficina (D-23.42).
    await setDoc(doc(db, 'oficinas', IMOB_A, 'leads', LEAD_A), {
      nome: 'Cliente Alpha',
      telefone: '34999990000',
      estagio: 'Novo Lead',
    });
    await setDoc(doc(db, 'oficinas', IMOB_B, 'leads', LEAD_B), {
      nome: 'Cliente Beta',
      telefone: '34999990001',
      estagio: 'Novo Lead',
    });
    await setDoc(doc(db, 'agenda_consultoria', `${DATA}_20:30`), {
      data: DATA,
      horario: '20:30',
      status: 'ocupado',
      clienteNome: 'Ana Souza',
      clienteImobiliaria: 'Imobiliária Alpha',
      clienteWhatsApp: '5534999999999',
    });
    await setDoc(doc(db, 'agenda_consultoria', `${DATA}_20:30`, 'contato', 'atual'), CONTATO_DA_RESERVA);
    await setDoc(doc(db, 'agenda_consultoria', `${DATA}_21:00`), {
      data: DATA,
      horario: '21:00',
      status: 'livre',
    });
  });
});

// ── App ANTIGO (grade com PII, sem contato) ────────────────────────────────

test('app antigo: criar reserva com PII na grade continua aceito', async () => {
  const db = firestoreDe(ambiente.authenticatedContext(UID_A));
  const grade = `agenda_consultoria/${DATA}_22:30`;

  await assertSucceeds(setDoc(doc(db, grade), reservaAntiga('22:30')));

  const salvo = await assertSucceeds(getDoc(doc(db, grade)));
  assert.equal(salvo.data().clienteNome, 'Ana Souza');
  assert.equal(salvo.data().status, 'ocupado');
});

test("app antigo: reservar um horário 'livre' → 'ocupado' com PII continua aceito", async () => {
  const db = firestoreDe(ambiente.authenticatedContext(UID_B));
  await assertSucceeds(setDoc(doc(db, GRADE_LIVRE), reservaAntiga('21:00')));

  const salvo = await assertSucceeds(getDoc(doc(db, GRADE_LIVRE)));
  assert.equal(salvo.data().clienteWhatsApp, '5534999999999');
});

test('app antigo: master liberta o horário escrevendo strings vazias', async () => {
  const db = firestoreDe(ambiente.authenticatedContext(UID_MASTER, { admin: true }));

  await assertSucceeds(
    setDoc(
      doc(db, GRADE_ANTIGA),
      {
        data: DATA,
        horario: '20:30',
        status: 'livre',
        clienteNome: '',
        clienteImobiliaria: '',
        clienteWhatsApp: '',
        criadoEm: serverTimestamp(),
      },
      { merge: true },
    ),
  );
});

test('app antigo: campos legados fora do limite de tamanho são recusados', async () => {
  const db = firestoreDe(ambiente.authenticatedContext(UID_A));

  await assertFails(
    setDoc(doc(db, 'agenda_consultoria', `${DATA}_22:30`), {
      data: DATA,
      horario: '22:30',
      status: 'ocupado',
      clienteNome: 'a'.repeat(121),
    }),
  );

  await assertFails(
    setDoc(doc(db, 'agenda_consultoria', `${DATA}_22:30`), {
      data: DATA,
      horario: '22:30',
      status: 'ocupado',
      clienteWhatsApp: '5'.repeat(21),
    }),
  );
});

test('visitante sem conta não grava na grade, nem durante a transição', async () => {
  const db = firestoreDe(ambiente.unauthenticatedContext());
  await assertFails(setDoc(doc(db, 'agenda_consultoria', `${DATA}_22:30`), reservaAntiga('22:30')));
});

// ── App NOVO (transação contato + grade limpa) ─────────────────────────────

test('app novo: transação contato + grade limpa continua aceita', async () => {
  const conta = ambiente.authenticatedContext(UID_A);
  const db = firestoreDe(conta);
  const docId = `${DATA}_22:30`;

  await assertSucceeds(
    runTransaction(db, async (tx) => {
      tx.set(doc(db, 'agenda_consultoria', docId, 'contato', 'atual'), {
        ...CONTATO_DA_RESERVA,
        criadoEm: serverTimestamp(),
      });
      tx.set(doc(db, 'agenda_consultoria', docId), { data: DATA, horario: '22:30', status: 'ocupado' });
    }),
  );

  const grade = await assertSucceeds(getDoc(doc(db, 'agenda_consultoria', docId)));
  assert.deepEqual(Object.keys(grade.data()).sort(), ['data', 'horario', 'status']);

  const contato = await assertSucceeds(getDoc(doc(db, 'agenda_consultoria', docId, 'contato', 'atual')));
  assert.equal(contato.data().clienteNome, 'Ana Souza');
});

test('app novo: grade limpa sem contato também é aceita (horário sem dado pessoal)', async () => {
  const db = firestoreDe(ambiente.authenticatedContext(UID_B));
  await assertSucceeds(
    setDoc(doc(db, 'agenda_consultoria', `${DATA}_23:00`), { data: DATA, horario: '23:00', status: 'ocupado' }),
  );
});

test('as duas gerações convivem e o contato só é público para a imobiliária dona', async () => {
  const conta = ambiente.authenticatedContext(UID_A);
  const db = firestoreDe(conta);
  const gradeNova = `agenda_consultoria/${DATA}_22:30`;

  await assertSucceeds(
    setDoc(doc(db, gradeNova, 'contato', 'atual'), { ...CONTATO_DA_RESERVA, clienteNome: 'Bruno Lima' }),
  );
  await assertSucceeds(setDoc(doc(db, gradeNova), { data: DATA, horario: '22:30', status: 'ocupado' }));

  const publico = firestoreDe(ambiente.unauthenticatedContext());

  // Reserva antiga: a grade ainda carrega PII — vazamento residual conhecido,
  // que fecha na etapa 4 (deploy de `firestore.rules` + migração aplicada).
  const antiga = await assertSucceeds(getDoc(doc(publico, GRADE_ANTIGA)));
  assert.equal(antiga.data().clienteNome, 'Ana Souza');

  // Reserva nova: a grade pública não tem PII.
  const nova = await assertSucceeds(getDoc(doc(publico, gradeNova)));
  assert.deepEqual(Object.keys(nova.data()).sort(), ['data', 'horario', 'status']);

  // O contato da reserva nova só é legível pela imobiliária que reservou.
  const contato = await assertSucceeds(getDoc(doc(db, gradeNova, 'contato', 'atual')));
  assert.equal(contato.data().clienteNome, 'Bruno Lima');
});

// ── Contato: fechado como no conjunto final ────────────────────────────────

test('contato: visitante sem conta não lê', async () => {
  const db = firestoreDe(ambiente.unauthenticatedContext());
  await assertFails(getDoc(doc(db, CONTATO_ANTIGO)));
});

test('contato: membro de OUTRA imobiliária não lê', async () => {
  const db = firestoreDe(ambiente.authenticatedContext(UID_B));
  await assertFails(getDoc(doc(db, CONTATO_ANTIGO)));
});

test('contato: membro da imobiliária do registro lê', async () => {
  const db = firestoreDe(ambiente.authenticatedContext(UID_A));
  const instantaneo = await assertSucceeds(getDoc(doc(db, CONTATO_ANTIGO)));
  assert.equal(instantaneo.data().clienteNome, 'Ana Souza');
  assert.equal(instantaneo.data().oficinaId, IMOB_A);
});

test('contato: master da plataforma lê de qualquer imobiliária', async () => {
  const db = firestoreDe(ambiente.authenticatedContext(UID_MASTER, { admin: true }));
  const instantaneo = await assertSucceeds(getDoc(doc(db, CONTATO_ANTIGO)));
  assert.equal(instantaneo.data().oficinaId, IMOB_A);
});

// ── D-23.42: o master da plataforma é membro de qualquer imobiliária ───────
// Prova direta da linha `isAdminPlataforma() ||` em `membroOficina(oid)`, numa
// subcoleção que NÃO tem atalho próprio para admin: `oficinas/{oid}/leads`.
// O conjunto de transição também precisa do master (é ele quem liberta horário
// e audita a fila enquanto a D-23.38 não fecha).

test('D-23.42: master (claim admin) lê o leads de outra imobiliária', async () => {
  const db = firestoreDe(ambiente.authenticatedContext(UID_MASTER, { admin: true }));
  const lead = await assertSucceeds(getDoc(doc(db, 'oficinas', IMOB_A, 'leads', LEAD_A)));
  assert.equal(lead.data().nome, 'Cliente Alpha');
});

test('D-23.42: master (claim admin) lê o leads de uma segunda imobiliária', async () => {
  const db = firestoreDe(ambiente.authenticatedContext(UID_MASTER, { admin: true }));
  const lead = await assertSucceeds(getDoc(doc(db, 'oficinas', IMOB_B, 'leads', LEAD_B)));
  assert.equal(lead.data().nome, 'Cliente Beta');
});

test('D-23.42: membro comum de OUTRA imobiliária continua sem ler o leads', async () => {
  const db = firestoreDe(ambiente.authenticatedContext(UID_B));
  await assertFails(getDoc(doc(db, 'oficinas', IMOB_A, 'leads', LEAD_A)));
});

test('D-23.42: conta sem claim admin não vira master', async () => {
  const db = firestoreDe(ambiente.authenticatedContext(UID_SEM_CLAIM, { admin: false }));
  // A conta funciona normalmente no próprio tenant…
  await assertSucceeds(getDoc(doc(db, 'oficinas', IMOB_B, 'leads', LEAD_B)));
  // …e segue barrada no tenant vizinho: não herdou poder de master.
  await assertFails(getDoc(doc(db, 'oficinas', IMOB_A, 'leads', LEAD_A)));
});

test('D-23.42: escrita do master passa em membroOficina e em ehGestor (regra intacta)', async () => {
  const master = firestoreDe(ambiente.authenticatedContext(UID_MASTER, { admin: true }));

  // leads: `update` é guardado por membroOficina(oid) → o master escreve.
  await assertSucceeds(
    updateDoc(doc(master, 'oficinas', IMOB_A, 'leads', LEAD_A), { estagio: 'Qualificado IA' }),
  );

  // notas_fiscais_imobi: `write` é guardado por ehGestor(oid), que já admitia
  // isAdminPlataforma() — o master passa sem alteração nenhuma na regra.
  await assertSucceeds(
    setDoc(doc(master, 'oficinas', IMOB_A, 'notas_fiscais_imobi', 'nf-alpha'), { id: 'nf-alpha' }),
  );
});

test('D-23.42: ehGestor continua barrando quem não é gestão do tenant', async () => {
  // Corretor do próprio tenant: é membro (membroOficina), mas não é gestor.
  const corretor = firestoreDe(ambiente.authenticatedContext(UID_A));
  await assertSucceeds(getDoc(doc(corretor, 'oficinas', IMOB_A, 'leads', LEAD_A)));
  await assertFails(
    setDoc(doc(corretor, 'oficinas', IMOB_A, 'notas_fiscais_imobi', 'nf-beta'), { id: 'nf-beta' }),
  );
});


