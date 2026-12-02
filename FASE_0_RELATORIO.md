# FASE 0 — RELATÓRIO DE SEGURANÇA BASE

**Branch:** `fase0-seguranca-base`  
**Data:** 29 de Novembro de 2026  
**Status da Fase:** Concluída com Sucesso (Sem alterações em código de produto)

---

## 1. Arquivos Alterados e Criados

Nenhum arquivo de código de produto foi modificado. Foram criados os seguintes arquivos de infraestrutura, auditoria e documentação:

1. `scripts/backup-firestore.sh` (Novo script executável para automação de exportação/backup do Firestore via `gcloud`).
2. `MAPA_CHAVES.md` (Mapeamento minucioso de todas as referências a variáveis `VITE_*` de IA e de todos os pontos de consumo de IA no frontend e backend).
3. `FASE_0_RELATORIO.md` (Este relatório consolidado com diagnósticos, instruções de teste, reversão e pendências).

---

## 2. O que Mudou e Diagnóstico Realizado

### 2.1. Script de Backup do Firestore (`scripts/backup-firestore.sh`)
- Foi criado o script shell parametrizável com formato:
  `gcloud firestore export gs://<BUCKET>/backup-$(date +%F) --project=<PROJECT_ID>`
- Suporta argumentos via CLI ou variáveis de ambiente (`FIRESTORE_BACKUP_BUCKET` e `GCP_PROJECT_ID`).
- Por padrão, usa o projeto configurado em `.firebaserc` (`express-ai-automation`).

#### Bucket e Permissões que Faltam:
1. **Bucket do Cloud Storage (GCS):**
   - Nome recomendado: `gs://express-ai-automation-firestore-backups`
   - O bucket precisa ser criado na mesma região (ou multi-região compatível) onde o banco Firestore está alocado (ex.: `southamerica-east1` ou `us-central1`).
   - Comando para criação:
     ```bash
     gcloud storage buckets create gs://express-ai-automation-firestore-backups --project=express-ai-automation --location=southamerica-east1
     ```
2. **Permissões IAM Necessárias no Google Cloud:**
   - **Conta de Serviço do Cloud Firestore**: O Firestore exporta usando a sua conta de serviço gerenciada pelo Google:
     `service-[PROJECT_NUMBER]@gcp-sa-firestore.iam.gserviceaccount.com` (ou `express-ai-automation@appspot.gserviceaccount.com` em projetos legados).
     - **Role necessária no bucket:** `roles/storage.admin` ou `roles/storage.objectAdmin`.
     - Comando:
       ```bash
       gcloud storage buckets add-iam-policy-binding gs://express-ai-automation-firestore-backups \
         --member="serviceAccount:service-[PROJECT_NUMBER]@gcp-sa-firestore.iam.gserviceaccount.com" \
         --role="roles/storage.objectAdmin"
       ```
   - **Usuário / Identidade que executa o script:**
     - **Role necessária no projeto:** `roles/datastore.importExportAdmin` (Cloud Datastore Import Export Admin) ou `roles/editor` / `roles/owner`.

---

### 2.2. Mapeamento de Chaves de IA e Chamadas Frontend (`MAPA_CHAVES.md`)
O mapeamento completo foi registrado em `MAPA_CHAVES.md`. Resumo dos pontos críticos:

1. **Variáveis com prefixo `VITE_` identificadas:**
   - `vite.config.js` (linhas 47-51): Mapeia em dev `VITE_DEEPSEEK_API_KEY`, `VITE_GROQ_API_KEY`, `VITE_GEMINI_API_KEY`, `VITE_ZHIPU_API_KEY`, `VITE_SILICONFLOW_API_KEY` para as variáveis de ambiente do processo.
   - `jevDecisionEngine.js` (linha 47): Lê `import.meta.env.VITE_TYPESAFE_API_KEY` (chave da API TypeSafe).
   - `hermesAgentConnector.js` (linha 19): Lê `import.meta.env.VITE_TELEGRAM_BOT_TOKEN`.
   - `.env` local: Armazena chaves de IA com o prefixo legado `VITE_*_API_KEY`.
2. **Chamadas de IA a partir do Frontend:**
   - **Chamadas Diretas a APIs externas:** `jevDecisionEngine.js` faz chamadas diretas para a API do TypeSafe (`https://api.typesafe.ai/v1/jev/*`), e `hermesAgentConnector.js` faz chamadas diretas para a API do Telegram (`https://api.telegram.org/bot*`).
   - **Chamadas via Proxy Seguro (`/api/ai`):** O frontend da aplicação (`src/hooks/`, `src/components/`, `src/agent/`) direciona 100% das suas requisições de IA para `POST /api/ai` com token Firebase (`cabecalhosIA()`). Nenhuma chave da OpenAI, DeepSeek, Groq ou Gemini é exposta no bundle React pelo código em `src/`.

---

### 2.3. Variáveis de Ambiente (`vercel.json` vs `.env.example`)
- O arquivo `vercel.json` atual **não declara bloco `env`**, pois as variáveis de produção da Vercel são gerenciadas via dashboard (`Settings -> Environment Variables`) ou Vercel CLI.
- No arquivo `.env.example`, as chaves de IA principais já estão documentadas sem o prefixo `VITE_`:
  - `DEEPSEEK_API_KEY=`
  - `GROQ_API_KEY=`
  - `GEMINI_API_KEY=`
  - `ZHIPU_API_KEY=`
  - `SILICONFLOW_API_KEY=`
- **Variáveis que precisam ser renomeadas (remoção do prefixo `VITE_`):**
  1. No `.env` local:
     - `VITE_DEEPSEEK_API_KEY` ➔ `DEEPSEEK_API_KEY`
     - `VITE_GROQ_API_KEY` ➔ `GROQ_API_KEY`
     - `VITE_GEMINI_API_KEY` ➔ `GEMINI_API_KEY`
     - `VITE_ZHIPU_API_KEY` ➔ `ZHIPU_API_KEY`
     - `VITE_SILICONFLOW_API_KEY` ➔ `SILICONFLOW_API_KEY`
  2. Em `jevDecisionEngine.js`:
     - `VITE_TYPESAFE_API_KEY` ➔ `TYPESAFE_API_KEY` (e mover chamadas do frontend para rota `/api/` serverless).
  3. Em `hermesAgentConnector.js`:
     - `VITE_TELEGRAM_BOT_TOKEN` ➔ `TELEGRAM_BOT_TOKEN` (uso exclusivo em processos de backend/bot).

---

## 3. Como Testar Manualmente

1. **Validação da Suíte de Testes:**
   ```bash
   node --test tests/*.test.mjs
   ```
   *Resultado esperado:* Todos os 212 testes devem passar (0 falhas).

2. **Validação de Build de Produção:**
   ```bash
   npm run build
   ```
   *Resultado esperado:* Build concluído com sucesso e geração dos assets Vite/PWA em `dist/`.

3. **Validação do Script de Backup:**
   ```bash
   # Teste de sintaxe bash
   bash -n scripts/backup-firestore.sh
   # Execução (requer gcloud autenticado e bucket criado)
   ./scripts/backup-firestore.sh express-ai-automation-firestore-backups express-ai-automation
   ```

---

## 4. Como Reverter

Como nenhuma alteração foi feita em código de produto, para reverter os arquivos criados nesta fase:
```bash
git checkout .
rm scripts/backup-firestore.sh MAPA_CHAVES.md FASE_0_RELATORIO.md
```

---

## 5. O que Ficou Pendente para o Operador / Desenvolvedor

1. **Criação do Bucket GCS:** Criar o bucket `gs://express-ai-automation-firestore-backups` no Google Cloud na mesma região do Firestore.
2. **Atribuição de IAM no GCS:** Conceder o papel `Storage Object Admin` à Service Account do Firestore (`service-[PROJECT_NUMBER]@gcp-sa-firestore.iam.gserviceaccount.com`).
3. **Ajuste do `.env` Local:** Alterar os nomes das variáveis no arquivo `.env` para remover o prefixo `VITE_` das chaves de IA (`DEEPSEEK_API_KEY`, etc.).
4. **Instalação do `gcloud` CLI:** Instalar o Google Cloud SDK no ambiente local caso pretenda disparar backups manualmente a partir desta máquina.
