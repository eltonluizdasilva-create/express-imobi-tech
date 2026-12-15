import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import { fileURLToPath } from 'node:url';
import { Buffer } from 'node:buffer';
import process from 'node:process';
import path from 'node:path';

function validarId(valor, rotulo) {
  const id = String(valor || '').trim();
  if (!id || id.includes('/') || id.length > 128) {
    throw new Error(`${rotulo} inválido ou ausente.`);
  }
  return id;
}

function dadosAusentes(documento, candidatos) {
  return Object.fromEntries(
    Object.entries(candidatos).filter(([chave]) => documento?.[chave] === undefined),
  );
}

export function planejarTenantPiloto({
  tenantId,
  uid,
  nome = '',
  oficina = null,
  imobiliaria = null,
  usuario = null,
  authUser = null,
}) {
  const id = validarId(tenantId, 'DEFAULT_IMOBILIARIA_ID');
  const donoUid = validarId(uid, 'UID do responsável');

  if (authUser?.uid && authUser.uid !== donoUid) {
    throw new Error('O usuário autenticado não corresponde ao UID informado.');
  }
  if (oficina?.donoUid && oficina.donoUid !== donoUid) {
    throw new Error('A oficina já aponta para outro responsável; nenhum dado foi alterado.');
  }
  if (imobiliaria?.donoUid && imobiliaria.donoUid !== donoUid) {
    throw new Error('O espelho imobiliário já aponta para outro responsável; nenhum dado foi alterado.');
  }
  if (usuario?.oficinaId && usuario.oficinaId !== id) {
    throw new Error('O usuário já está vinculado a outra oficina; nenhum dado foi alterado.');
  }
  if (usuario?.imobiliariaId && usuario.imobiliariaId !== id) {
    throw new Error('O usuário já está vinculado a outra imobiliária; nenhum dado foi alterado.');
  }
  if (usuario?.papel && !['dono', 'admin', 'master'].includes(usuario.papel)) {
    throw new Error('O usuário não tem papel de gestão; o script não promove corretores.');
  }
  const statusOficina = String(oficina?.status || '').toLowerCase();
  const statusImobiliaria = String(imobiliaria?.status || '').toLowerCase();
  if (oficina?.ativo === false || ['inativo', 'suspenso', 'cancelado'].includes(statusOficina)
    || imobiliaria?.ativo === false || ['inativo', 'suspenso', 'cancelado'].includes(statusImobiliaria)) {
    throw new Error('O tenant está inativo; o script não reativa contas.');
  }

  const nomeFinal = String(
    nome || oficina?.nomeOficina || oficina?.nome || imobiliaria?.nomeImobiliaria || imobiliaria?.nome || '',
  ).trim();
  if (!nomeFinal || nomeFinal.length > 120) {
    throw new Error('Informe --nome (até 120 caracteres) para completar o cadastro piloto.');
  }

  return {
    oficina: dadosAusentes(oficina, {
      uid: id,
      donoUid,
      nomeOficina: nomeFinal,
      nome: nomeFinal,
      segmento: 'imobiliario',
      ativo: true,
      plano: 'gratis',
      isPro: false,
      nivelInteligencia: 'padrao',
    }),
    imobiliaria: dadosAusentes(imobiliaria, {
      id,
      uid: id,
      donoUid,
      nome: nomeFinal,
      nomeImobiliaria: nomeFinal,
      ativo: true,
      status: 'ativo',
      origem: 'espelho_oficinas',
    }),
    usuario: dadosAusentes(usuario, {
      uid: donoUid,
      oficinaId: id,
      imobiliariaId: id,
      papel: 'dono',
      email: authUser?.email || '',
      nome: authUser?.displayName || nomeFinal,
    }),
  };
}

function lerCredencial() {
  const direta = process.env.FIREBASE_SERVICE_ACCOUNT || process.env.GOOGLE_APPLICATION_CREDENTIALS_JSON;
  const base64 = process.env.FIREBASE_SERVICE_ACCOUNT_BASE64;
  const texto = direta || (base64 ? Buffer.from(base64, 'base64').toString('utf8') : '');
  if (!texto) throw new Error('Configure FIREBASE_SERVICE_ACCOUNT ou FIREBASE_SERVICE_ACCOUNT_BASE64.');

  let conta;
  try {
    conta = JSON.parse(texto);
  } catch {
    throw new Error('A credencial Firebase Admin não contém JSON válido.');
  }
  if (!conta?.client_email || !conta?.private_key) {
    throw new Error('A credencial Firebase Admin está incompleta.');
  }
  return conta;
}

function lerArgumentos(argv) {
  const opcoes = {};
  for (let i = 0; i < argv.length; i += 1) {
    const argumento = argv[i];
    if (argumento === '--apply') opcoes.aplicar = true;
    else if (argumento === '--dry-run') opcoes.aplicar = false;
    else if (['--tenant-id', '--uid', '--nome'].includes(argumento)) {
      opcoes[argumento.slice(2)] = argv[i + 1] || '';
      i += 1;
    } else if (argumento !== '--help') {
      throw new Error(`Opção desconhecida: ${argumento}`);
    }
  }
  return opcoes;
}

async function executar() {
  const opcoes = lerArgumentos(process.argv.slice(2));
  if (process.argv.includes('--help')) {
    console.log('Uso: node scripts/tenant-piloto.mjs --uid <UID> [--tenant-id <ID>] [--nome <nome>] [--apply]');
    console.log('Padrão: somente leitura (dry-run). --apply grava apenas campos ausentes.');
    return;
  }

  const tenantId = validarId(opcoes['tenant-id'] || process.env.DEFAULT_IMOBILIARIA_ID, 'DEFAULT_IMOBILIARIA_ID');
  const uid = validarId(opcoes.uid, '--uid');
  const credencial = lerCredencial();
  const appExistente = getApps().find((app) => app.name === 'express-imobi-tenant-piloto');
  const app = appExistente || initializeApp({
    credential: cert(credencial),
    projectId: credencial.project_id || process.env.FIREBASE_PROJECT_ID,
  }, 'express-imobi-tenant-piloto');
  const firestore = getFirestore(app);
  const authUser = await getAuth(app).getUser(uid);
  const refs = {
    oficina: firestore.doc(`oficinas/${tenantId}`),
    imobiliaria: firestore.doc(`imobiliarias/${tenantId}`),
    usuario: firestore.doc(`usuarios/${uid}`),
  };

  await firestore.runTransaction(async (transacao) => {
    const [snapOficina, snapImobiliaria, snapUsuario] = await Promise.all([
      transacao.get(refs.oficina),
      transacao.get(refs.imobiliaria),
      transacao.get(refs.usuario),
    ]);
    const plano = planejarTenantPiloto({
      tenantId,
      uid,
      nome: opcoes.nome,
      oficina: snapOficina.exists ? snapOficina.data() : null,
      imobiliaria: snapImobiliaria.exists ? snapImobiliaria.data() : null,
      usuario: snapUsuario.exists ? snapUsuario.data() : null,
      authUser,
    });

    console.log(JSON.stringify({
      modo: opcoes.aplicar ? 'apply' : 'dry-run',
      tenantId,
      uid,
      documentos: {
        [`oficinas/${tenantId}`]: plano.oficina,
        [`imobiliarias/${tenantId}`]: plano.imobiliaria,
        [`usuarios/${uid}`]: plano.usuario,
      },
    }, null, 2));

    if (opcoes.aplicar) {
      for (const [chave, ref] of Object.entries(refs)) {
        const dados = plano[chave];
        if (Object.keys(dados).length) transacao.set(ref, dados, { merge: true });
      }
    }
  });
}

const caminhoAtual = process.argv[1] ? path.resolve(process.argv[1]) : '';
if (caminhoAtual === fileURLToPath(import.meta.url)) {
  executar().catch((erro) => {
    console.error(`Falha na validação do tenant piloto: ${erro.message}`);
    process.exitCode = 1;
  });
}
