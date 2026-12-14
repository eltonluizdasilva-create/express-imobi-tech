import assert from 'node:assert/strict';
import { distribuirLeadPolen } from '../src/lib/roletaPolen.js';

const state = {
  team: [
    { id: 'corretor-2', nome: 'Corretor B', whatsapp: '5534999990002', ativo: true },
    { id: 'corretor-1', nome: 'Corretor A', whatsapp: '5534999990001', ativo: true },
    { id: 'corretor-inativo', nome: 'Corretor Inativo', ativo: false },
  ],
  pointer: 0,
  lead: { id: 'lead-1', statusAtendimento: 'ia_polen' },
  tenantReads: [],
};

const db = {
  collection(path) {
    return { path };
  },
  doc(path) {
    return { path };
  },
  async runTransaction(callback) {
    return callback({
      get: async (ref) => {
        state.tenantReads.push(ref.path);
        if (ref.path === 'oficinas/imob-a/equipe') {
          return {
            docs: state.team.map((item) => ({
              id: item.id,
              data: () => item,
            })),
          };
        }
        if (ref.path === 'oficinas/imob-a/configuracoes/roletaPolen') {
          return {
            exists: state.pointer !== null,
            data: () => ({ ponteiro: state.pointer }),
          };
        }
        if (ref.path === 'oficinas/imob-a/leads_imobi/lead-1') {
          return {
            exists: true,
            data: () => state.lead,
          };
        }
        throw new Error(`Leitura inesperada: ${ref.path}`);
      },
      set: (ref, dados) => {
        assert.equal(ref.path, 'oficinas/imob-a/configuracoes/roletaPolen');
        state.pointer = dados.ponteiro;
      },
      update: (ref, dados) => {
        assert.equal(ref.path, 'oficinas/imob-a/leads_imobi/lead-1');
        state.lead = { ...state.lead, ...dados };
      },
    });
  },
};

const primeira = await distribuirLeadPolen({
  db,
  corretoraId: 'imob-a',
  leadId: 'lead-1',
});
assert.equal(primeira.ok, true);
assert.equal(primeira.corretor.id, 'corretor-1');
assert.equal(state.lead.statusAtendimento, 'aguardando_corretor');

state.lead.statusAtendimento = 'ia_polen';
const segunda = await distribuirLeadPolen({
  db,
  imobiliariaId: 'imob-a',
  leadId: 'lead-1',
});
assert.equal(segunda.corretor.id, 'corretor-2');
assert.ok(state.tenantReads.every((path) => path.startsWith('oficinas/imob-a/')));

state.lead.statusAtendimento = 'atendimento_humano';
const protegida = await distribuirLeadPolen({
  db,
  imobiliariaId: 'imob-a',
  leadId: 'lead-1',
});
assert.equal(protegida.ok, false);
assert.equal(protegida.motivo, 'atendimento_humano');

console.log('PASS  distribuirLeadPolen: transação round-robin isolada por imobiliária');
