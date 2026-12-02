MODO SOMENTE LEITURA. Branch: continue em fase0-seguranca-base. Não edite arquivos do projeto, não faça deploy, não rode `vercel env pull`. NUNCA escreva valores de chaves, tokens ou senhas em arquivo, log ou chat: só nomes de variável, arquivo, linha e contagens. Se for citar um padrão, use ***.

DOMÍNIO DE PRODUÇÃO: https://express-imobi-tech-dqgx.vercel.app

1. vite.config.js: mostre o arquivo completo com valores mascarados. Para cada bloco (define, server.proxy, envPrefix, loadEnv...) diga as linhas e se vale para o BUILD de produção ou só para o dev.

2. Bundle LOCAL: rode `npm run build` e varra TODOS os .js e .html de dist/ (todos os chunks, não só index). Para cada arquivo com ocorrências, informe nome e contagem de: sk-[A-Za-z0-9]{20,}, gsk_, AIza (confirme que o único é o valor de VITE_FIREBASE_API_KEY, sem imprimir), token de bot do Telegram (\d{8,10}:AA...), Zhipu ([0-9a-f]{32}\.[A-Za-z0-9]{16}), $aact_ (Asaas), private_key. Conte também as referências a: api.deepseek.com, api.groq.com, generativelanguage.googleapis.com, open.bigmodel.cn, api.siliconflow, api.telegram.org, api.typesafe.ai.

3. Bundle de PRODUÇÃO: baixe https://express-imobi-tech-dqgx.vercel.app/ , extraia todos os scripts referenciados (e os chunks carregados dinamicamente que aparecem no index) e aplique exatamente os mesmos testes do item 2. Compare tamanho com o dist/ local. Liste também TODOS os nomes `VITE_[A-Z0-9_]+` que aparecem no bundle de produção (só os nomes), para sabermos quais variáveis estão embutidas, e diga se import.meta.env é embutido como objeto inteiro.

4. Código vivo ou morto: src/hermesAgentConnector.js e src/jevDecisionEngine.js (ou onde estiverem) são importados por algum componente que entra no bundle de produção? Mostre a cadeia de imports e diga se estão em uso.

5. .env: está no .gitignore? `git ls-files` lista algum .env? `git log --all --diff-filter=A --name-only -- ".env*"` (só nomes de arquivo e hash).

6. Commits b31eed76 e d02f101b: em qual arquivo/linha apareceram os padrões de chave? Parecem valores reais ou placeholders (ex.: "sua_chave_aqui")? Sem copiar valor. Se reais, de qual provedor.

7. Vercel: se a CLI estiver logada e o projeto ligado, rode `vercel env ls` e informe só NOMES e ambientes (Production/Preview/Development). Quais variáveis começam com VITE_ e quais são de IA/pagamento/Telegram? Se a CLI não estiver logada, escreva "NÃO VERIFICADO" e siga.

8. Em api/ai.js e demais rotas /api: liste os nomes de process.env.* lidos, para confirmar que batem com os nomes do .env.example.

Escreva FASE_0B_RELATORIO.md com cada item e, no final, estas conclusões objetivas:
- Há chave de IA, Asaas ou Telegram no bundle de PRODUÇÃO? (sim/não/qual provedor, sem valor)
- O front chama algum provedor de IA direto, sem passar por /api/ai?
- É preciso rotacionar chaves? Quais provedores e por quê.
- Hermes e Jev: em uso ou desligar?
- Escopo recomendado da Fase 1, em passos curtos.
