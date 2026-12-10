/**
 * tests/emulador/agenda-rules.test.mjs
 * ============================================================================
 * Prova das regras da agenda de consultoria contra o EMULADOR do Firestore
 * (`@firebase/rules-unit-testing`) — não é leitura de texto: cada caso faz uma
 * operação real e o emulador avalia `firestore.rules`.
 *
 *   agenda_consultoria/{docId}               → grade pública (data, horario, status)
 *   agenda_consultoria/{docId}/contato/atual → dado pessoal do cliente
 *
 * Como correr (o emulador tem de estar no ar):
 *   firebase emulators:exec --only firestore --project demo-express-vazamento ^
 *     "node --test tests/emulador/agenda-rules.test.mjs"
 *
 * Fora de `tests/*.test.mjs` de propósito: a suíte normal (240 testes) não
 * depende de emulador nem de Java.
 *
 * ⚠️  Correr SOZINHO: `initializeTestEnvironment` carrega o ruleset no emulador
 * do projeto, e o último a carregar passa a valer para todos os clientes. Rodar
 * este arquivo junto com `agenda-rules-transicao.test.mjs` mistura os dois
 * conjuntos (o de transição aceita PII) e produz falhas falsas.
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
import { doc, getDoc, setDoc, updateDoc, deleteDoc, runTransaction, serverTimestamp } from 'firebase/firestore';

const PROJETO = 'demo-express-vazamento';
const HOST = process.env.FIRESTORE_EMULATOR_HOST?.split(':')[0] || '127.0.0.1';
const PORTA = Number(process.env.FIRESTORE_EMULATOR_HOST?.split(':')[1] || 8080);

const DATA = '2026-12-15';
const HORARIO = '20:30';
const GRADE = `agenda_consultoria/${DATA}_${HORARIO}`;
const CONTATO = `${GRADE}/contato/atual`;

/** Imobiliária que reserva, imobiliária vizinha e o master da plataforma. */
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
      rules: readFileSync(new URL('../../firestore.rules', import.meta.url), 'utf8'),
    },
  });
});

after(async () => {
  await ambiente?.cleanup();
});

beforeEach(async () => {
  await ambiente.clearFirestore();
  // Semeadura com as rules desligadas: vínculos de usuário + uma reserva antiga.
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
    await setDoc(doc(db, 'agenda_consultoria', `${DATA}_${HORARIO}`), {
      data: DATA,
      horario: HORARIO,
      status: 'ocupado',
    });
    await setDoc(doc(db, 'agenda_consultoria', `${DATA}_${HORARIO}`, 'contato', 'atual'), CONTATO_DA_RESERVA);
  });
});

// ── Grade pública ─────────────────────────────────────────────────────────

test('a grade é legível sem conta e devolve só data, horário e status', async () => {
  const db = firestoreDe(ambiente.unauthenticatedContext());
  const instantaneo = await assertSucceeds(getDoc(doc(db, GRADE)));
  const dados = instantaneo.data();
  assert.deepEqual(Object.keys(dados).sort(), ['data', 'horario', 'status']);
  assert.equal(dados.status, 'ocupado');
  assert.equal(dados.clienteNome, undefined);
  assert.equal(dados.clienteWhatsApp, undefined);
});

test('qualquer conta autenticada reserva um horário livre (grade, sem PII)', async () => {
  const db = firestoreDe(ambiente.authenticatedContext(UID_B));
  await assertSucceeds(
    setDoc(doc(db, 'agenda_consultoria', `${DATA}_21:00`), {
      data: DATA,
      horario: '21:00',
      status: 'ocupado',
    }),
  );
});

test('gravar nome do cliente na grade pública é recusado', async () => {
  const db = firestoreDe(ambiente.authenticatedContext(UID_A));
  await assertFails(
    setDoc(doc(db, 'agenda_consultoria', `${DATA}_21:30`), {
      data: DATA,
      horario: '21:30',
      status: 'ocupado',
      clienteNome: 'Ana Souza',
    }),
  );
});

test('gravar WhatsApp do cliente na grade pública é recusado', async () => {
  const db = firestoreDe(ambiente.authenticatedContext(UID_A));
  await assertFails(
    setDoc(doc(db, 'agenda_consultoria', `${DATA}_22:00`), {
      data: DATA,
      horario: '22:00',
      status: 'ocupado',
      clienteWhatsApp: '5534999999999',
    }),
  );
});

test('visitante sem conta não grava na grade', async () => {
  const db = firestoreDe(ambiente.unauthenticatedContext());
  await assertFails(
    setDoc(doc(db, 'agenda_consultoria', `${DATA}_22:30`), {
      data: DATA,
      horario: '22:30',
      status: 'ocupado',
    }),
  );
});

test('a tela reserva por setDoc: horário livre vira ocupado', async () => {
  const db = firestoreDe(ambiente.authenticatedContext(UID_B));
  await assertSucceeds(
    setDoc(doc(db, 'agenda_consultoria', `${DATA}_21:00`), {
      data: DATA,
      horario: '21:00',
      status: 'ocupado',
    }),
  );
});

test('a transação da tela (contato + grade) é aceita de ponta a ponta', async () => {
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

  const publico = firestoreDe(ambiente.unauthenticatedContext());
  const grade = await assertSucceeds(getDoc(doc(publico, 'agenda_consultoria', docId)));
  assert.deepEqual(Object.keys(grade.data()).sort(), ['data', 'horario', 'status']);

  const contato = await assertSucceeds(getDoc(doc(db, 'agenda_consultoria', docId, 'contato', 'atual')));
  assert.equal(contato.data().clienteNome, 'Ana Souza');
  assert.equal(contato.data().oficinaId, IMOB_A);
});

test('membro comum não liberta um horário ocupado', async () => {
  const db = firestoreDe(ambiente.authenticatedContext(UID_A));
  await assertFails(
    updateDoc(doc(db, GRADE), { data: DATA, horario: HORARIO, status: 'livre' }),
  );
});

test('membro comum não apaga a grade; o master apaga', async () => {
  const membro = firestoreDe(ambiente.authenticatedContext(UID_A));
  await assertFails(deleteDoc(doc(membro, GRADE)));

  const master = firestoreDe(ambiente.authenticatedContext(UID_MASTER, { admin: true }));
  await assertSucceeds(deleteDoc(doc(master, GRADE)));
});

// ── Contato (dado pessoal) ────────────────────────────────────────────────

test('visitante sem conta não lê o contato da reserva', async () => {
  const db = firestoreDe(ambiente.unauthenticatedContext());
  await assertFails(getDoc(doc(db, CONTATO)));
});

test('membro da imobiliária que reservou lê o contato', async () => {
  const db = firestoreDe(ambiente.authenticatedContext(UID_A));
  const instantaneo = await assertSucceeds(getDoc(doc(db, CONTATO)));
  assert.equal(instantaneo.data().clienteNome, 'Ana Souza');
});

test('membro de OUTRA imobiliária não lê o contato', async () => {
  const db = firestoreDe(ambiente.authenticatedContext(UID_B));
  await assertFails(getDoc(doc(db, CONTATO)));
});

test('master da plataforma lê o contato de qualquer imobiliária', async () => {
  const db = firestoreDe(ambiente.authenticatedContext(UID_MASTER, { admin: true }));
  const instantaneo = await assertSucceeds(getDoc(doc(db, CONTATO)));
  assert.equal(instantaneo.data().oficinaId, IMOB_A);
});

test('reserva completa: contato na subcoleção privada, grade pública limpa', async () => {
  const db = firestoreDe(ambiente.authenticatedContext(UID_A));
  const gradeNova = `agenda_consultoria/${DATA}_23:00`;

  await assertSucceeds(
    setDoc(doc(db, gradeNova, 'contato', 'atual'), { ...CONTATO_DA_RESERVA, clienteNome: 'Bruno Lima' }),
  );
  await assertSucceeds(
    setDoc(doc(db, gradeNova), { data: DATA, horario: '23:00', status: 'ocupado' }),
  );

  const publico = firestoreDe(ambiente.unauthenticatedContext());
  const grade = await assertSucceeds(getDoc(doc(publico, gradeNova)));
  assert.deepEqual(Object.keys(grade.data()).sort(), ['data', 'horario', 'status']);
  assert.equal(grade.data().clienteNome, undefined);
  assert.equal(grade.data().clienteWhatsApp, undefined);

  const contato = await assertSucceeds(getDoc(doc(db, gradeNova, 'contato', 'atual')));
  assert.equal(contato.data().clienteNome, 'Bruno Lima');
  assert.equal(contato.data().clienteWhatsApp, CONTATO_DA_RESERVA.clienteWhatsApp);
});

test('ninguém cria contato em nome de outra imobiliária', async () => {
  const db = firestoreDe(ambiente.authenticatedContext(UID_B));
  await assertFails(
    setDoc(doc(db, 'agenda_consultoria', `${DATA}_21:00`, 'contato', 'atual'), CONTATO_DA_RESERVA),
  );
});

test('visitante sem conta não cria contato, mesmo apontando para uma imobiliária', async () => {
  const db = firestoreDe(ambiente.unauthenticatedContext());
  await assertFails(
    setDoc(doc(db, 'agenda_consultoria', `${DATA}_21:00`, 'contato', 'atual'), CONTATO_DA_RESERVA),
  );
});

test('contato sem oficinaId válido não é criado', async () => {
  const db = firestoreDe(ambiente.authenticatedContext(UID_A));
  await assertFails(
    setDoc(doc(db, 'agenda_consultoria', `${DATA}_21:00`, 'contato', 'atual'), {
      clienteNome: 'Ana Souza',
      clienteWhatsApp: '5534999999999',
    }),
  );
});

test('contato não é alterado nem apagado por membro comum; o master apaga', async () => {
  const membro = firestoreDe(ambiente.authenticatedContext(UID_A));
  await assertFails(updateDoc(doc(membro, CONTATO), { clienteWhatsApp: '5500000000000' }));
  await assertFails(deleteDoc(doc(membro, CONTATO)));

  const master = firestoreDe(ambiente.authenticatedContext(UID_MASTER, { admin: true }));
  await assertSucceeds(deleteDoc(doc(master, CONTATO)));
});

// ── D-23.42: o master da plataforma é membro de qualquer imobiliária ───────
// Prova direta da linha `isAdminPlataforma() ||` em `membroOficina(oid)`, numa
// subcoleção que NÃO tem atalho próprio para admin: `oficinas/{oid}/leads`.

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
