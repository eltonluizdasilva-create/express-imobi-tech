#!/usr/bin/env node
/**
 * scripts/migrar-reservas-contato.mjs
 * ============================================================================
 * Migração da agenda de consultoria para o contrato da D-23.38.
 *
 * ANTES:  agenda_consultoria/{data}_{horario}  ← nome, imobiliária e WhatsApp
 *                                               do cliente na GRADE PÚBLICA
 * DEPOIS: agenda_consultoria/{data}_{horario}                ← data, horario, status
 *         agenda_consultoria/{data}_{horario}/contato/atual  ← dado pessoal
 *
 * O script lê cada reserva antiga, grava o contato na subcoleção privada
 * (PRIMEIRO) e só depois remove os campos pessoais da grade (DEPOIS) — a mesma
 * ordem que a tela usa numa transação.
 *
 * USO
 *   node scripts/migrar-reservas-contato.mjs --oficina <id>            # SIMULA (padrão)
 *   node scripts/migrar-reservas-contato.mjs --oficina <id> --aplicar  # GRAVA
 *
 * OPÇÕES
 *   --oficina <id>            imobiliária dona da agenda (usada quando a reserva
 *                            antiga não tem `oficinaId`). Obrigatório.
 *   --aplicar                 grava de verdade. Sem esta flag nada é escrito.
 *   --limite <n>              processa no máximo n reservas com dado pessoal.
 *   --sobrescrever-contato    substitui contato/atual já existente (por padrão
 *                            o contato existente é preservado).
 *   --projeto <id>            projeto Firebase (por padrão vem da credencial).
 *   --ajuda                   mostra esta ajuda.
 *
 * CREDENCIAL (nunca no código)
 *   FIREBASE_SERVICE_ACCOUNT            JSON da conta de serviço, inline
 *   scripts/service-account.json        arquivo ao lado deste script
 *   scripts-locais/service-account.json arquivo na pasta local histórica
 *   GOOGLE_APPLICATION_CREDENTIALS      application default credentials
 *   Os dois ficheiros `service-account*.json` estão no .gitignore.
 *
 * MODO EMULADOR (validação sem produção)
 *   Com FIRESTORE_EMULATOR_HOST definido, o script liga-se ao emulador e
 *   `--aplicar` só é aceito junto com `--emulador` — a trava impede que um
 *   `--aplicar` digitado sem intenção escreva no ambiente errado.
 * ============================================================================
 */
import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { initializeApp, cert, applicationDefault } from 'firebase-admin/app';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';

const AQUI = dirname(fileURLToPath(import.meta.url));
const COLECAO = 'agenda_consultoria';
const CAMPOS_PESSOAIS = ['clienteNome', 'clienteImobiliaria', 'clienteWhatsApp'];
const MAX_OPERACOES_POR_LOTE = 400; // 2 operações por reserva
const ORIGEM = 'migracao-d-23.38';

const AJUDA = `
Migração das reservas antigas da agenda para o contrato da D-23.38.

  node scripts/migrar-reservas-contato.mjs --oficina <id>            # simula
  node scripts/migrar-reservas-contato.mjs --oficina <id> --aplicar  # grava

  --oficina <id>           imobiliária dona da agenda (obrigatório)
  --aplicar                grava de verdade (padrão = só simulação)
  --limite <n>             processa no máximo n reservas com dado pessoal
  --sobrescrever-contato   substitui contato/atual existente
  --projeto <id>           projeto Firebase
  --emulador               confirma que a escrita pode ir para o emulador local
  --ajuda                  esta ajuda

Sem credencial e com FIRESTORE_EMULATOR_HOST definido, corre no emulador. Aí a
escrita só é aceita com --emulador, para --aplicar nunca apontar sem intenção
ao ambiente errado. Nada é escrito sem --aplicar.
`;

function lerArgumentos(argv) {
  const opcoes = {
    oficina: '',
    aplicar: false,
    limite: 0,
    sobrescreverContato: false,
    projeto: '',
    emulador: false,
    ajuda: false,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    const proximo = () => {
      const valor = argv[i + 1];
      if (!valor || valor.startsWith('--')) throw new Error(`"${arg}" precisa de um valor`);
      i += 1;
      return valor;
    };

    if (arg === '--ajuda' || arg === '-h' || arg === '--help') opcoes.ajuda = true;
    else if (arg === '--aplicar') opcoes.aplicar = true;
    else if (arg === '--emulador') opcoes.emulador = true;
    else if (arg === '--sobrescrever-contato') opcoes.sobrescreverContato = true;
    else if (arg === '--oficina') opcoes.oficina = proximo().trim();
    else if (arg === '--projeto') opcoes.projeto = proximo().trim();
    else if (arg === '--limite') {
      const n = Number(proximo());
      if (!Number.isInteger(n) || n <= 0) throw new Error('--limite precisa ser inteiro positivo');
      opcoes.limite = n;
    } else throw new Error(`opção desconhecida: ${arg}`);
  }

  return opcoes;
}

/** Nome abreviado para o log — o relatório nunca mostra o dado pessoal inteiro. */
function mascararNome(nome) {
  const partes = String(nome || '').trim().split(/\s+/).filter(Boolean);
  if (!partes.length) return '(sem nome)';
  return partes.map((parte) => `${parte[0].toUpperCase()}***`).join(' ');
}

/** Telefone só com os 4 últimos dígitos visíveis. */
function mascararTelefone(numero) {
  const digitos = String(numero || '').replace(/\D/g, '');
  if (digitos.length < 4) return '(sem telefone)';
  return `***${digitos.slice(-4)}`;
}

/** Mesmo formato que a tela grava: só dígitos, com DDI 55 quando faltar. */
function normalizarWhatsApp(valor) {
  const digitos = String(valor || '').replace(/\D/g, '');
  if (!digitos) return '';
  return digitos.startsWith('55') ? digitos : `55${digitos}`;
}

function carregarCredencial() {
  const inline = process.env.FIREBASE_SERVICE_ACCOUNT?.trim();
  if (inline) {
    const dados = inline.startsWith('{')
      ? JSON.parse(inline)
      : JSON.parse(readFileSync(inline, 'utf8'));
    return cert(dados);
  }

  // Procurado primeiro ao lado do script e depois na pasta local histórica
  // (scripts-locais/), para o arquivo da conta de serviço continuar onde já
  // estava. Ambos os caminhos estão no .gitignore (`service-account*.json`).
  const candidatos = [
    resolve(AQUI, 'service-account.json'),
    resolve(AQUI, '..', 'scripts-locais', 'service-account.json'),
  ];
  for (const arquivo of candidatos) {
    if (existsSync(arquivo)) return cert(JSON.parse(readFileSync(arquivo, 'utf8')));
  }

  if (process.env.GOOGLE_APPLICATION_CREDENTIALS) return applicationDefault();

  return null;
}

/** Todas as reservas da coleção, paginadas por 300. */
async function listarReservas(db) {
  const reservas = [];
  let ultimo = null;

  for (;;) {
    let consulta = db.collection(COLECAO).orderBy('__name__').limit(300);
    if (ultimo) consulta = consulta.startAfter(ultimo);
    const pagina = await consulta.get();
    if (pagina.empty) break;
    reservas.push(...pagina.docs);
    if (pagina.size < 300) break;
    ultimo = pagina.docs[pagina.docs.length - 1];
  }

  return reservas;
}

async function principal() {
  const opcoes = lerArgumentos(process.argv.slice(2));
  if (opcoes.ajuda) {
    console.log(AJUDA);
    return 0;
  }

  if (!opcoes.oficina) {
    console.error('Falta --oficina <id>: é a imobiliária dona da agenda, usada quando a reserva antiga não tem oficinaId.');
    return 1;
  }

  const emulador = process.env.FIRESTORE_EMULATOR_HOST?.trim() || '';
  if (emulador && opcoes.aplicar && !opcoes.emulador) {
    console.error(
      'FIRESTORE_EMULATOR_HOST está definido: confirme a escrita no emulador com --emulador ' +
        '(proteção contra --aplicar apontar para o ambiente errado).',
    );
    return 1;
  }
  if (opcoes.emulador && !emulador) {
    console.error('--emulador só faz sentido com FIRESTORE_EMULATOR_HOST definido.');
    return 1;
  }

  const credencial = emulador ? null : carregarCredencial();
  if (!emulador && !credencial) {
    console.error('Sem credencial: defina FIREBASE_SERVICE_ACCOUNT ou crie scripts-locais/service-account.json.');
    return 1;
  }

  const projeto = opcoes.projeto || process.env.GCLOUD_PROJECT || process.env.GOOGLE_CLOUD_PROJECT || undefined;
  if (emulador && !projeto) {
    console.error('No emulador é preciso --projeto <id> (ex.: --projeto demo-express-vazamento).');
    return 1;
  }

  // `credential: undefined` é rejeitado pelo Admin SDK: só entra quando existe.
  const opcoesApp = {};
  if (projeto) opcoesApp.projectId = projeto;
  if (credencial) opcoesApp.credential = credencial;
  const app = initializeApp(opcoesApp);
  const db = getFirestore(app);

  const todas = await listarReservas(db);
  const comPii = todas.filter((reserva) =>
    CAMPOS_PESSOAIS.some((campo) => reserva.get(campo) !== undefined && reserva.get(campo) !== ''),
  );
  const alvo = opcoes.limite ? comPii.slice(0, opcoes.limite) : comPii;

  console.log(`Coleção ${COLECAO}: ${todas.length} reserva(s), ${comPii.length} com dado pessoal na grade.`);
  console.log(
    `Modo: ${opcoes.aplicar ? 'APLICAR (grava de verdade)' : 'SIMULAÇÃO (nada é escrito)'}` +
      (emulador ? ` — EMULADOR ${emulador} (nunca produção)` : ' — PRODUÇÃO'),
  );
  console.log(`Imobiliária usada quando a reserva antiga não tem oficinaId: ${opcoes.oficina}`);

  if (!alvo.length) {
    console.log('Nada a migrar: a grade já está limpa.');
    return 0;
  }

  const resumo = { migradas: 0, contatoPreservado: 0, ignoradas: 0, erros: 0 };
  let lote = db.batch();
  let operacoes = 0;

  const confirmarLote = async () => {
    if (!operacoes) return;
    if (opcoes.aplicar) await lote.commit();
    lote = db.batch();
    operacoes = 0;
  };

  for (const reserva of alvo) {
    const oficinaId = String(reserva.get('oficinaId') || opcoes.oficina || '').trim();
    if (!oficinaId) {
      resumo.ignoradas += 1;
      console.warn(`- ${reserva.id}: sem oficinaId — ignorada`);
      continue;
    }

    const nome = reserva.get('clienteNome') || '';
    const whatsapp = normalizarWhatsApp(reserva.get('clienteWhatsApp'));
    const imobiliaria = reserva.get('clienteImobiliaria') || '';
    const contatoRef = reserva.ref.collection('contato').doc('atual');

    let contatoExistente = null;
    try {
      contatoExistente = await contatoRef.get();
    } catch (erro) {
      resumo.erros += 1;
      console.error(`- ${reserva.id}: não foi possível ler contato/atual (${erro?.message || erro})`);
      continue;
    }

    if (contatoExistente.exists && !opcoes.sobrescreverContato) {
      resumo.contatoPreservado += 1;
      console.log(`- ${reserva.id}: contato/atual já existe (preservado); limpo o dado pessoal da grade`);
    } else {
      // PRIMEIRO o contato: o dado pessoal passa a viver fora da grade pública.
      lote.set(contatoRef, {
        oficinaId,
        clienteNome: String(nome).trim(),
        clienteImobiliaria: String(imobiliaria).trim(),
        clienteWhatsApp: whatsapp,
        criadoEm: reserva.get('criadoEm') || FieldValue.serverTimestamp(),
        migradoEm: FieldValue.serverTimestamp(),
        origem: ORIGEM,
      });
      operacoes += 1;
      resumo.migradas += 1;
      console.log(
        `- ${reserva.id}: contato → ${mascararNome(nome)} / ${mascararTelefone(whatsapp)} (imobiliária ${oficinaId})`,
      );
    }

    // DEPOIS a grade: saem os campos pessoais, o horário continua ocupado.
    lote.update(reserva.ref, {
      clienteNome: FieldValue.delete(),
      clienteImobiliaria: FieldValue.delete(),
      clienteWhatsApp: FieldValue.delete(),
    });
    operacoes += 1;

    // 2 operações por reserva: o limite é par, o par nunca parte a meio.
    if (operacoes >= MAX_OPERACOES_POR_LOTE) await confirmarLote();
  }

  await confirmarLote();

  console.log('\nResumo:');
  console.log(`  contatos gravados ....: ${resumo.migradas}`);
  console.log(`  contatos preservados .: ${resumo.contatoPreservado}`);
  console.log(`  ignoradas ............: ${resumo.ignoradas}`);
  console.log(`  erros ................: ${resumo.erros}`);
  if (!opcoes.aplicar) console.log('\nSimulação: nada foi gravado. Repita com --aplicar para aplicar.');

  return resumo.erros ? 2 : 0;
}

principal()
  .then((codigo) => process.exit(codigo))
  .catch((erro) => {
    console.error('Falhou:', erro?.message || erro);
    process.exit(1);
  });
