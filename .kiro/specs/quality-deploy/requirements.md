# Requirements Document — Quality e Deploy

## Introdução

Esta spec cobre a qualidade e o processo de deploy do NexTask Manager. Inclui testes de integração para o módulo de autenticação, validação de variáveis de ambiente, arquivos `.env.example` documentados, configuração de build de produção e documentação de deploy. O objetivo é garantir que o projeto possa ser entregue com confiança e facilmente replicado em novos ambientes.

---

## Glossário

- **Testes de Integração**: testes que exercitam endpoints HTTP reais com banco e sessão simulados via supertest
- **build de produção**: `vite build` para web, `tsc` para api
- **env.example**: arquivo com todas as variáveis de ambiente documentadas, sem valores reais
- **deploy**: processo de colocar a aplicação em ambiente de produção (Railway, Render ou Vercel)

---

## Requisitos

### Requisito 1 — Testes de Integração de Auth

**User Story:** As a developer, I want automated integration tests for the auth endpoints so that I can refactor with confidence.

#### Critérios de Aceitação

1. THE test suite SHALL usar Vitest + supertest para testar os endpoints de autenticação.
2. THE test suite SHALL cobrir o cenário: `POST /api/auth/register` com dados válidos retorna HTTP 201 com `{ id, name, email, role }`.
3. THE test suite SHALL cobrir o cenário: `POST /api/auth/register` com email duplicado retorna HTTP 409.
4. THE test suite SHALL cobrir o cenário: `POST /api/auth/login` com credenciais válidas retorna HTTP 200 e define cookie de sessão.
5. THE test suite SHALL cobrir o cenário: `POST /api/auth/login` com senha incorreta retorna HTTP 401.
6. THE test suite SHALL cobrir o cenário: `POST /api/auth/logout` destrói a sessão e retorna HTTP 200.
7. THE test suite SHALL cobrir o cenário: acesso a rota protegida sem sessão retorna HTTP 401.
8. THE test suite SHALL cobrir o cenário: acesso a rota protegida com sessão válida retorna HTTP 200.

---

### Requisito 2 — Validação de Env no Boot (Teste)

**User Story:** As a developer, I want a test that verifies the API fails to start when required environment variables are missing, so that I can confirm the guard works correctly.

#### Critérios de Aceitação

1. THE test SHALL verificar que o processo do backend encerra com código de saída não-zero quando `SESSION_SECRET` estiver ausente.
2. THE test SHALL verificar que a mensagem de erro listando os campos inválidos é impressa no stderr.
3. THE test SHALL usar variáveis de ambiente de teste isoladas (não poluir o processo principal).

---

### Requisito 3 — Arquivos `.env.example`

**User Story:** As a new developer, I want complete `.env.example` files so that I can configure the project without guessing which variables are needed.

#### Critérios de Aceitação

1. THE `apps/api/.env.example` SHALL documentar com comentários explicativos: `DATABASE_URL`, `REDIS_URL`, `SESSION_SECRET`, `PORT`, `NODE_ENV`, `CORS_ORIGIN`, `SUPABASE_URL`, `SUPABASE_SERVICE_KEY`.
2. THE `apps/web/.env.example` SHALL documentar com comentário explicativo: `VITE_API_URL`.
3. Nenhum arquivo `.env.example` SHALL conter valores reais de credenciais.
4. Ambos os arquivos `.env.example` SHALL estar listados no `.gitignore` como exceção (i.e., devem ser commitados).

---

### Requisito 4 — Build de Produção

**User Story:** As a DevOps engineer, I want production build commands configured so that the apps can be built for deployment.

#### Critérios de Aceitação

1. THE `apps/web` SHALL ter um script `build` que executa `vite build` e gera artefatos em `dist/`.
2. THE `apps/api` SHALL ter um script `build` que executa `tsc` e gera artefatos em `dist/`.
3. THE `apps/api` SHALL ter um script `start` que executa `node dist/server.js` para produção.
4. WHEN o script `build` da raiz for executado via `pnpm -r build`, THEN ambos os apps SHALL compilar sem erros de TypeScript.

---

### Requisito 5 — Documentação de Deploy

**User Story:** As a developer, I want deployment documentation so that I can deploy the application to a cloud provider without prior knowledge of the project.

#### Critérios de Aceitação

1. THE `README.md` na raiz SHALL conter: descrição do projeto, pré-requisitos, como rodar localmente, estrutura do monorepo.
2. THE `README.md` SHALL documentar todas as variáveis de ambiente necessárias com descrição de cada uma.
3. THE `README.md` SHALL documentar a ordem de deploy recomendada: banco de dados (Supabase) → API (Railway ou Render) → Web (Vercel).
4. THE `README.md` SHALL listar os comandos necessários: `pnpm install`, `pnpm prisma migrate deploy`, `pnpm build`, `pnpm start`.

---

### Requisito 6 — Configuração de Ambiente de Teste

**User Story:** As a developer, I want a test environment setup so that integration tests run with isolated database and session state.

#### Critérios de Aceitação

1. THE test suite SHALL usar um banco de dados separado para testes (variável `DATABASE_URL` de teste).
2. THE test suite SHALL limpar os dados criados após cada teste usando `afterEach` ou `afterAll`.
3. THE `apps/api/package.json` SHALL ter um script `test` que executa `vitest run` (sem modo watch).
4. THE test suite SHALL poder ser executado com `pnpm test` sem depender de um servidor em execução (o supertest sobe o servidor internamente).
