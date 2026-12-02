# VERIF_RELATORIO — auditoria de segredos e regras (modo somente leitura)

> Executado em 2026-11-29. Nenhum arquivo de código, regra ou configuração foi alterado, nenhum
> commit/push/deploy foi feito. Nenhum valor de chave, token, senha ou URL com credencial é
> reproduzido aqui — apenas nomes de variável, caminhos, hashes, datas e contagens.
> O julgamento "parece real" / "parece placeholder" foi feito **por formato** (comprimento,
> alfabeto, prefixo, presença de máscara), sem transcrever conteúdo.

Contexto do repositório local:

- branch atual: `fase0-seguranca-base` — HEAD `832dbaa3` (2026-11-27T22:12:52+10:00)
- total de commits em todas as refs: **298**
- refs locais: `fase0-seguranca-base` (atual), `backup-admin-seguro`, `main`
- refs remotas: `origin/main`, `origin/HEAD`, `oficina-ia/main`, `oficina-ia/master`

---

## 1. Histórico do Git — os três commits pedidos

| Commit | Hash completo | Data (`git log -1 --format=%cI`) | Assunto | .env* tocado |
|---|---|---|---|---|
| `f0d82fc9` | `f0d82fc9480a10bdd0edd3bd85188c4c02187cab` | `2026-11-14T16:45:24+10:00` | feat: motor nacional 27 UFs, PTAM COFECI NBR 14.653, radar captacao e diretor IA | `R100 imobi1106.txt -> .env` (renomeação de `imobi1106.txt` para `.env`, conteúdo idêntico) |
| `3991c417` | `3991c4174fe94e08bc2be47b26b36bc126f93aed` | `2026-03-20T14:05:05-03:00` | Estrutura 100% limpa e na raiz | `A .env` (adição) |
| `742296c2` | `742296c25b04f070da3abbfc7f7928ab15beefea` | `2026-03-09T02:00:19-03:00` | versao estavel V9 | `A .env` (adição) |

Observação: os três commits **não estão no `origin`** (remoto público) — ver §3.1. Eles existem
apenas no remoto `oficina-ia`.

### 1.1 `f0d82fc9` — `.env` (17 variáveis)

| # | Nome da variável | Julgamento por formato |
|---|---|---|
| 1 | `VITE_FIREBASE_API_KEY` | parece real |
| 2 | `VITE_FIREBASE_AUTH_DOMAIN` | parece real |
| 3 | `VITE_FIREBASE_PROJECT_ID` | parece real |
| 4 | `VITE_FIREBASE_STORAGE_BUCKET` | parece real |
| 5 | `VITE_FIREBASE_MESSAGING_SENDER_ID` | parece real |
| 6 | `VITE_FIREBASE_APP_ID` | parece real |
| 7 | `VITE_GEMINI_API_KEY` | parece real |
| 8 | `VITE_GROQ_API_KEY` | parece real |
| 9 | `VITE_SU` | parece real (formato de endereço de e-mail) |
| 10 | `VITE_SU_WPP` | parece real (formato numérico/telefone) |
| 11 | `VITE_DEEPSEEK_API_KEY` | parece real |
| 12 | `VITE_ZHIPU_API_KEY` | parece real |
| 13 | `VITE_SILICONFLOW_API_KEY` | parece real |
| 14 | `TYPESAFE_API_KEY` | parece placeholder (valor vazio) |
| 15 | `TELEGRAM_BOT_TOKEN` | parece real |
| 16 | `SUPABASE_URL` | parece placeholder (valor vazio) |
| 17 | `SUPABASE_KEY` | parece placeholder (valor vazio) |

Total: **17 variáveis — 14 "parece real", 3 "parece placeholder"**.

### 1.2 `3991c417` — `.env` (9 variáveis)

| # | Nome da variável | Julgamento por formato |
|---|---|---|
| 1 | `VITE_FIREBASE_API_KEY` | parece real |
| 2 | `VITE_FIREBASE_AUTH_DOMAIN` | parece real |
| 3 | `VITE_FIREBASE_PROJECT_ID` | parece real |
| 4 | `VITE_FIREBASE_STORAGE_BUCKET` | parece real |
| 5 | `VITE_FIREBASE_MESSAGING_SENDER_ID` | parece real |
| 6 | `VITE_FIREBASE_APP_ID` | parece real |
| 7 | `VITE_GROQ_API_KEY` | parece real |
| 8 | `VITE_SU` | parece real (formato de endereço de e-mail) |
| 9 | `VITE_SU_WPP` | parece real (formato numérico/telefone) |

Total: **9 variáveis — todas "parece real"**.

### 1.3 `742296c2` — `.env` (9 variáveis)

| # | Nome da variável | Julgamento por formato |
|---|---|---|
| 1 | `VITE_FIREBASE_API_KEY` | parece real |
| 2 | `VITE_FIREBASE_AUTH_DOMAIN` | parece real |
| 3 | `VITE_FIREBASE_PROJECT_ID` | parece real |
| 4 | `VITE_FIREBASE_STORAGE_BUCKET` | parece real |
| 5 | `VITE_FIREBASE_MESSAGING_SENDER_ID` | parece real |
| 6 | `VITE_FIREBASE_APP_ID` | parece real |
| 7 | `VITE_GEMINI_API_KEY` | parece real |
| 8 | `VITE_SU` | parece real (formato de endereço de e-mail) |
| 9 | `VITE_SU_WPP` | parece real (formato numérico/telefone) |

Total: **9 variáveis — todas "parece real"**.

### 1.4 Esses `.env` ainda estão versionados hoje?

- `git ls-files | grep -i "\.env"` → **somente `.env.example`**. Nenhum `.env` real está versionado
  hoje em nenhuma ref: `git ls-tree origin/main -- .env .env.example` devolve apenas `.env.example`;
  `git ls-tree oficina-ia/main -- .env .env.example` não devolve nada.
- `.env` existe **no disco** (não versionado, ignorado pelo Git). O `.env` do disco tem hoje os
  mesmos 17 nomes de variável do commit `f0d82fc9` (avaliado apenas por nome, sem leitura de valor).
- O conteúdo continua acessível no **histórico** dos commits citados.

### 1.5 `.env` está no `.gitignore`?

- **Sim.** `git check-ignore -v .env` → `.gitignore:35:.env*` casa com `.env`.
- Existe também a regra `.gitignore:41:scripts-locais/`.

### 1.6 Histórico completo do caminho `.env` (todos os refs)

| Commit | Data | Status | Assunto |
|---|---|---|---|
| `742296c2` | 2026-03-09T02:00:19-03:00 | `A` | versao estavel V9 |
| `3991c417` | 2026-03-20T14:05:05-03:00 | `A` | Estrutura 100% limpa e na raiz |
| `590478ed` | 2026-04-03T04:55:05-03:00 | (merge, sem alteração listada) | Resolvendo conflitos de histórico |
| `788f850a` | 2026-04-03T05:16:59-03:00 | `M` | Ajuste manual do .env sem conflitos |
| `413a59a4` | 2026-05-13T02:27:09-03:00 | `M` | feat: implementa Hub de Agentes com Groq Llama 3.3-70B e otimiza polidor |
| `7a5e4e9b` | 2026-10-30T23:38:58-03:00 | `D` | feat: adiciona código-fonte base para o Express Imobi Tech |
| `f0d82fc9` | 2026-11-14T16:45:24+10:00 | `A` (R100 de `imobi1106.txt`) | feat: motor nacional 27 UFs, PTAM COFECI NBR 14.653, radar captacao e diretor IA |
| `f2574f3d` | 2026-11-14T16:56:49+10:00 | `D` | chore: remove segredos e artefatos de build do indice |

`git log --oneline fase0-seguranca-base -- .env` e `git log --oneline backup-admin-seguro -- .env`
→ **vazios**: os branches locais não têm `.env` no histórico.

### 1.7 Alcance dos commits com `.env`

| Commit | Refs que o contêm |
|---|---|
| `f0d82fc9` | `oficina-ia/main` (contido; o `.env` foi removido depois, em `f2574f3d`, atual ponta de `oficina-ia/main`); **não** em `origin/main`, **não** nos branches locais |
| `3991c417` | `oficina-ia/main`, `oficina-ia/master`; **não** em `origin/main` |
| `742296c2` | `oficina-ia/main`, `oficina-ia/master`; **não** em `origin/main` |

Consequência objetiva: as variáveis "parece real" do histórico estão no repositório **`oficina-ia`**,
não no repositório público `express-imobi-tech`.

---

## 2. Outros segredos no histórico

### 2.1 Conta de serviço do Firebase

| Verificação | Resultado |
|---|---|
| Nomes de arquivo em qualquer commit contendo `adminsdk`, `serviceAccount`, `service-account`, `*firebase-adminsdk*.json` | **nenhum** (`git log --all --name-only` filtrado) |
| Arquivos `.json` já adicionados ao histórico | 187 — os únicos com nome "suspeito" são `node_modules/js-tokens/package.json` e `node_modules/keyv/package.json` (falsos positivos do filtro `key`/`token`, bibliotecas de terceiros) |
| Ocorrências de `private_key` (caminhos únicos, todos os commits) | `api/_firestoreAdmin.js`, `scripts/lib/brainStore.js` (código que lê a credencial de variável de ambiente), `AUDITORIA.md`, `PROMPT_FASE0B.md`, `PROMPT_VERIF.md` (documentação/instruções) |
| Ocorrências de `BEGIN PRIVATE KEY` | `AUDITORIA.md` e `FASE_0B_RELATORIO.md`, ambos no commit `550b1c75` — **menção textual**, sem bloco `BEGIN ... END` válido: o trecho está mascarado (verificado por regex; conteúdo interno é `***` / "0 ocorrências") |
| Ocorrências de `firebase-adminsdk` | apenas `PROMPT_VERIF.md` (texto de instruções de auditoria) |

**Conclusão §2.1: não existe conta de serviço do Firebase (JSON com `private_key`) no histórico.**

No disco existe `scripts-locais/service-account.json` — **ignorado** por `.gitignore:41
scripts-locais/`, **nunca** commitado (`git ls-files scripts-locais` vazio;
`git log --all -- scripts-locais/service-account.json` vazio).

### 2.2 Outros segredos encontrados no histórico (somente caminhos)

Busca por padrões de formato de credencial (`AIza…` Firebase, `gsk_…` Groq, `sk-…` estilo OpenAI,
token de bot Telegram `NNNNNNNN:AA…`), em **todos** os commits de **todas** as refs:

| Arquivo com material de credencial | Refs onde aparece |
|---|---|
| `.env` | somente refs privadas/locais (`oficina-ia`) |
| `imobi1106.txt` (origem do `.env`) | somente refs privadas/locais |
| `cleanup_db.js` (versões antigas, ex. commit `082f3e94`) | somente refs privadas/locais |
| `dist/assets/index-BO76z8QO.js`, `dist/assets/index-Ch2M55ZW.js`, `dist/assets/AbaAjudaIA-qXqT4DXD.js`, `dist/assets/AdminNovo-C_dxxnZu.js` (bundle de build com chaves `VITE_*` embutidas) | somente refs privadas/locais |
| `src/hooks/useAgentesIA.js`, `src/hooks/hermesClient.js` (versões antigas, chave embutida no código) | somente refs privadas/locais |

**Nas refs públicas (`origin/main`, 82 commits) nenhum desses padrões aparece** — `git grep` sobre os
82 commits públicos devolveu zero ocorrências para os quatro padrões. O `dist/` existe apenas em
disco hoje (não está em `origin/main`). O `cleanup_db.js` atual (blob `a7bdee32…`, presente no HEAD
e em `origin/main`) **não** contém nenhum dos padrões.

---

## 3. Repositório remoto

### 3.1 `git remote -v` (URLs mascaradas)

```
origin       https://github.com/eltonluizdasilva-create/express-imobi-tech.git (fetch)
origin       https://github.com/eltonluizdasilva-create/express-imobi-tech.git (push)
oficina-ia   https://github.com/eltonluizdasilva-create/oficina-ia.git (fetch)
oficina-ia   https://github.com/eltonluizdasilva-create/oficina-ia.git (push)
```

Nenhuma das URLs contém `usuario:senha@` nem token na query string — nada a mascarar além do próprio
caminho; autenticação é feita pelo credential manager do Windows/Git.

### 3.2 Visibilidade (consulta sem autenticação)

`curl -s -o /dev/null -w "%{http_code}" https://api.github.com/repos/<owner>/<repo>`

| Repositório | Código | Leitura |
|---|---|---|
| `eltonluizdasilva-create/express-imobi-tech` (`origin`) | **200** | **PÚBLICO** |
| `eltonluizdasilva-create/oficina-ia` (`oficina-ia`) | **404** | **PRIVADO** (ou inexistente sem login) |

Rede não bloqueada — as duas consultas foram respondidas pelo GitHub.

---

## 4. `storage.rules` local

### 4.1 Bloco genérico de tenant (linhas 51–54)

```javascript
/* ---------------- Módulos existentes (fotos, laudos, desmanche) ------ */
match /oficinas/{oficinaId}/{allPaths=**} {
  allow read: if autenticado();
  allow write: if autenticado() && tamanhoOk();
}
```

Análise do que ele usa:

| Verificação | Resultado |
|---|---|
| Usa custom claim (`request.auth.token.*`)? | **Não** neste bloco |
| Usa `firestore.get()` / `firestore.exists()`? | **Não** (nenhuma ocorrência no arquivo) |
| Usa função de tenant? | **Não** neste bloco — só a função auxiliar `autenticado()` (`request.auth != null`) e `tamanhoOk()` (limite de 12 MB). `tipoPermitido()` (imagem/PDF) **não** é aplicado aqui |
| Efeito prático | Qualquer usuário autenticado (de **qualquer** oficina) lê, cria, sobrescreve e apaga arquivos em `/oficinas/{qualquerOficina}/…` fora dos caminhos com regra mais específica — não há isolamento por tenant neste ramo |

Único bloco com isolamento estrito (linhas 44–48, crédito):

```javascript
match /oficinas/{oficinaId}/credito/{processoId}/{arquivo} {
  allow read: if daOficina(oficinaId);
  allow create, update: if daOficina(oficinaId) && tipoPermitido() && tamanhoOk();
  allow delete: if daOficina(oficinaId);
}
```

`daOficina()` = `autenticado() && (request.auth.token.oficinaId == oficinaId || request.auth.token.admin == true)`
→ aqui **usa custom claim** e falha fechado enquanto o claim não existir.

Fecho total (linhas 57–59): `match /{allPaths=**} { allow read, write: if false; }`.

Outros `allow ... if request.auth != null` puros: **apenas** as duas linhas do bloco genérico acima;
não há outro `match` com permissão baseada só em "está logado".

Nota técnica (sem alterar nada): o comentário do topo do arquivo diz que "Storage Rules NÃO
conseguem ler o Firestore". O recurso `firestore.get()/exists()` existe hoje nas regras de Storage —
mas o arquivo, como está, realmente **não** usa esse recurso.

### 4.2 Histórico e estado local dos arquivos de regras

`git log --oneline -5 -- storage.rules firestore.rules`:

```
1dedeee7 feat: adiciona alternador Modo Lite e ajustes de navegacao mobile
d02f101b feat: adiciona esteira cartorio, triagem de credito e ajustes de UI
03d7a421 fix: corrige build e atualiza agenda de suporte
6262df54 feat: blindagem juridica nas abas e ajuste de cadastro
9ff4d402 fix: serialize signup profile creation
```

`git status --short storage.rules firestore.rules` → **vazio** (nenhuma alteração não commitada nos
dois arquivos).

O próprio arquivo declara (linhas 15–17): "Este arquivo NÃO foi publicado. Publicar exige:
`firebase deploy --only storage`".

### 4.3 `firebase.json` — regras configuradas

| Produto | Arquivo de regras |
|---|---|
| Firestore | `firestore.rules` (`firestore.rules`) |
| Storage | `storage.rules` (`storage.rules`) |
| Functions | `functions/`, runtime `nodejs20`, predeploy `node scripts/sync-planos.cjs` |

---

## 5. Aviso obrigatório

**NÃO É POSSÍVEL VERIFICAR AQUI o que está PUBLICADO no Firebase; conferir no console.**

---

## 6. Conclusões objetivas

### 6.1 Repositório público ou privado

- **`express-imobi-tech` (`origin`) → PÚBLICO** (HTTP 200 sem autenticação). 82 commits, sem `.env`
  e sem nenhum padrão de chave no histórico (verificado commit a commit).
- **`oficina-ia` → PRIVADO / 404 sem login.** É nele que vivem os três commits auditados e todo o
  histórico com credenciais.

### 6.2 Variáveis do histórico que são de serviços externos (nomes, sem valores)

| Serviço externo | Variáveis |
|---|---|
| Firebase / Google Cloud (frontend) | `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_STORAGE_BUCKET`, `VITE_FIREBASE_MESSAGING_SENDER_ID`, `VITE_FIREBASE_APP_ID` |
| Google Gemini | `VITE_GEMINI_API_KEY` |
| Groq | `VITE_GROQ_API_KEY` |
| DeepSeek | `VITE_DEEPSEEK_API_KEY` |
| Zhipu / GLM | `VITE_ZHIPU_API_KEY` |
| SiliconFlow | `VITE_SILICONFLOW_API_KEY` |
| Telegram Bot API | `TELEGRAM_BOT_TOKEN` |
| Supabase | `SUPABASE_URL`, `SUPABASE_KEY` — ambas **vazias** (placeholder) |
| Typesafe | `TYPESAFE_API_KEY` — **vazia** (placeholder) |
| Valores pessoais/operacionais (não são chaves, mas são dados) | `VITE_SU` (formato e-mail), `VITE_SU_WPP` (formato telefone) |

Marcadas "parece real": 14 no commit `f0d82fc9` (API keys Gemini/Groq/DeepSeek/Zhipu/SiliconFlow,
token de bot Telegram e os 6 identificadores Firebase). As 3 restantes (`TYPESAFE_API_KEY`,
`SUPABASE_URL`, `SUPABASE_KEY`) estão vazias.

### 6.3 Existe conta de serviço do Firebase no histórico?

**Não.** Nenhum `*adminsdk*.json`, `serviceAccount*`, `service-account*` ou JSON com bloco
`private_key` real em nenhum commit. As menções a `private_key` / `BEGIN PRIVATE KEY` são texto de
documentação, mascaradas. Existe apenas o arquivo local `scripts-locais/service-account.json`, que é
ignorado pelo Git (`.gitignore:41`) e nunca foi commitado.

### 6.4 `storage.rules` local está aberta ou fechada?

**Parcialmente aberta.** O ramo `match /oficinas/{oficinaId}/{allPaths=**}` está **aberto a qualquer
usuário autenticado**, de qualquer oficina, para leitura **e** escrita (até 12 MB, com qualquer
`contentType`) — não usa custom claim, não usa `firestore.get()`, não usa função de tenant.
Estão **fechados**: `match /oficinas/{oficinaId}/credito/...` (exige claim `oficinaId` ou
`admin == true`) e `match /{allPaths=**}` (nega tudo fora de `oficinas/`).

### 6.5 Riscos imediatos decorrentes desta auditoria (sem valores)

1. As chaves "parece real" do histórico estão no repositório privado `oficina-ia`, **não** no
   público — o vazamento público via Git não se confirma.
2. Ainda assim, o histórico do `oficina-ia` contém os valores em texto claro (`f0d82fc9` e o antigo
   `imobi1106.txt`), e o bundle de build (`dist/assets/*.js`) continha essas mesmas chaves embutidas —
   confirma que as variáveis `VITE_*` vão para o JavaScript entregue ao navegador. Qualquer pessoa com
   acesso ao site publicado consegue lê-las, mesmo com o repositório privado.
3. `VITE_GEMINI_API_KEY`, `VITE_GROQ_API_KEY`, `VITE_DEEPSEEK_API_KEY`, `VITE_ZHIPU_API_KEY`,
   `VITE_SILICONFLOW_API_KEY`, `VITE_SU`, `VITE_SU_WPP` e `TELEGRAM_BOT_TOKEN` não têm prefixo público
   seguro (o `VITE_` só controla o empacotamento, não protege o valor) → devem ser tratadas como
   comprometidas e rotacionadas; no lugar delas, o padrão do projeto é chamar `/api/*` (serverless),
   onde a chave fica em variável de ambiente do servidor.
4. O `.env` do disco continua com os mesmos 17 nomes de variável (não versionado, ignorado) e o
   `dist/` local existe — ambos fora do Git.
5. Exposição efetiva de regras e de chaves **publicadas** no Firebase exige conferência no console
   (ver §5). Esta auditoria cobre apenas disco e histórico Git.

---

### Comandos-chave executados (para reprodução)

```
git log -1 --format='%h %cI %s' f0d82fc9 3991c417 742296c2
git show --name-status --format='' <commit>          # arquivos .env* por commit
git show <commit>:<path>                             # nomes de variável, sem impressão de valor
git ls-files | grep -i "\.env"
git check-ignore -v .env
git log --all --name-only                            # busca de nomes de conta de serviço
git grep -l -I "private_key" $(git rev-list --all)
git remote -v
curl -s -o /dev/null -w "%{http_code}" https://api.github.com/repos/<owner>/<repo>
git log --oneline -5 -- storage.rules firestore.rules
git status --short storage.rules firestore.rules
```

