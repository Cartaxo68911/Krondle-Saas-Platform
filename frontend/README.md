# Krondle Frontend

O frontend do Krondle é o painel administrativo utilizado pelos negócios para gerir o sistema de marcações.

Foi desenvolvido com **Next.js e React**.

O frontend comunica exclusivamente com o backend via API REST.

---

# Estrutura do frontend


frontend/src

app/
admin
dashboard
login

components/
admin
calendar
common
shell
theme
ui

features/
appointments
calendar
exceptions
services
staff
working-hours

hooks/

lib/
api
contracts
env.ts
supabaseClient.ts

state/
styles/


---

# Organização do código

O frontend está dividido em três níveis principais:

UI Components  
Feature Modules  
API Layer

---

# Components

A pasta `components` contém componentes reutilizáveis de interface.

Exemplos:

- botões
- modais
- inputs
- cards
- layout do dashboard

---

# Features

Cada funcionalidade do sistema está isolada em `features`.

Exemplos:

- services
- staff
- appointments
- calendar
- working-hours

Cada feature normalmente contém:

- hooks
- chamadas API
- lógica específica

---

# API Layer

A comunicação com o backend acontece em:


src/lib/api


O `apiClient` é responsável por:

- enviar requests
- incluir o JWT do utilizador
- tratar erros

---

# Autenticação

O login é feito com Supabase.

Fluxo:

1. utilizador faz login
2. Supabase devolve sessão
3. frontend guarda sessão
4. requests para backend incluem token
