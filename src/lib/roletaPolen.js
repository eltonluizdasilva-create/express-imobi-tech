import { collection, doc, runTransaction } from 'firebase/firestore';

function obterTenantId({ imobiliariaId, corretoraId, leadData }) {
  return String(
    imobiliariaId ||
      corretoraId ||
      leadData?.imobiliariaId ||
      leadData?.corretoraId ||
      '',
  ).trim();
}

function refDocumento(db, caminho) {
  return typeof db.doc === 'function' ? db.doc(caminho) : doc(db, ...caminho.split('/'));
}

function refColecao(db, caminho) {
  return typeof db.collection === 'function'
    ? db.collection(caminho)
    : collection(db, ...caminho.split('/'));
}

function documentoExiste(snapshot) {
  return typeof snapshot?.exists === 'function' ? snapshot.exists() : Boolean(snapshot?.exists);
}

async function executarTransacao(db, callback) {
  return typeof db.runTransaction === 'function'
    ? db.runTransaction(callback)
    : runTransaction(db, callback);
}

/**
 * Distribui um lead em transação round-robin, sem consultar ou alterar outro tenant.
 * `corretoraId` é aceito como alias legado do identificador da imobiliária.
 */
export async function distribuirLeadPolen({
  db,
  imobiliariaId,
  corretoraId,
  leadId,
  leadData = {},
} = {}) {
  const tenantId = obterTenantId({ imobiliariaId, corretoraId, leadData });
  if (!db || !tenantId || !leadId) {
    throw new Error('db, imobiliariaId/corretoraId e leadId são obrigatórios para distribuir o lead Pólen.');
  }

  const equipeRef = refColecao(db, `oficinas/${tenantId}/equipe`);
  const filaRef = refDocumento(db, `oficinas/${tenantId}/configuracoes/roletaPolen`);
  const leadRef = refDocumento(db, `oficinas/${tenantId}/leads_imobi/${leadId}`);

  return executarTransacao(db, async (transaction) => {
    const [equipeSnapshot, filaSnapshot, leadSnapshot] = await Promise.all([
      transaction.get(equipeRef),
      transaction.get(filaRef),
      transaction.get(leadRef),
    ]);

    if (!documentoExiste(leadSnapshot)) {
      throw new Error(`Lead ${leadId} não encontrado na imobiliária ${tenantId}.`);
    }

    const leadAtual = leadSnapshot.data() || {};
    if (leadAtual.statusAtendimento === 'atendimento_humano') {
      return { ok: false, motivo: 'atendimento_humano', imobiliariaId: tenantId };
    }

    const corretoresAtivos = (equipeSnapshot.docs || [])
      .map((snapshot) => ({ id: snapshot.id, ...snapshot.data() }))
      .filter((corretor) => corretor.ativo !== false && String(corretor.nome || '').trim())
      .sort((a, b) => a.id.localeCompare(b.id));

    if (!corretoresAtivos.length) {
      return { ok: false, motivo: 'sem_corretor_ativo', imobiliariaId: tenantId };
    }

    const filaAtual = documentoExiste(filaSnapshot) ? filaSnapshot.data() || {} : {};
    const ponteiro = Number.isInteger(filaAtual.ponteiro) ? filaAtual.ponteiro : 0;
    const indice = ((ponteiro % corretoresAtivos.length) + corretoresAtivos.length) % corretoresAtivos.length;
    const corretor = corretoresAtivos[indice];

    transaction.set(filaRef, {
      ponteiro: (indice + 1) % corretoresAtivos.length,
      atualizadoEm: new Date(),
    }, { merge: true });
    transaction.update(leadRef, {
      corretorId: corretor.id,
      corretorResponsavel: corretor.nome,
      corretorWhatsapp: corretor.whatsapp || corretor.telefone || '',
      distribuidoPorRoleta: true,
      statusAtendimento: 'aguardando_corretor',
      atendimentoAtribuidoEm: new Date(),
    });

    return {
      ok: true,
      imobiliariaId: tenantId,
      corretor: {
        id: corretor.id,
        nome: corretor.nome,
        whatsapp: corretor.whatsapp || corretor.telefone || '',
      },
    };
  });
}
