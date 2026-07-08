# Krondle Backend

O backend do Krondle é responsável por toda a lógica de negócio do sistema.

Ele expõe uma API REST utilizada pelo painel admin e também processa mensagens recebidas via WhatsApp.

O backend é construído com **FastAPI** e organizado em duas camadas principais:

- **Routes** — endpoints HTTP
- **Services** — lógica de negócio

As rotas recebem pedidos e delegam a execução para os services.

---

# Estrutura do backend
backend/app

main.py
config.py

routes/
admin/
booking.py
webhooks.py

services/
availability.py
booking_service.py
customer_service.py
datetime_utils.py
meta_sender.py
meta.py
supabase.py
whatsapp_bot.py


---

# Como o backend funciona

Quando um pedido HTTP chega ao backend:

1. A rota FastAPI recebe o pedido.
2. A rota valida dados e autenticação.
3. A rota chama um **service**.
4. O service executa a lógica de negócio.
5. O service comunica com o Supabase ou APIs externas.
6. A resposta é devolvida ao cliente.

As rotas não devem conter lógica complexa.

Toda a lógica deve viver nos services.

---

# Rotas principais

## Rotas admin

Estas rotas são utilizadas pelo frontend.

Exemplos:
/api/admin/services
/api/admin/staff
/api/admin/calendar
/api/admin/appointments


Todas estas rotas requerem autenticação via JWT do Supabase.

---

## Rotas de booking

Estas rotas permitem criar e consultar marcações.

Exemplos:
GET /api/appointments
POST /api/appointments
PATCH /api/appointments/{id}

Estas rotas utilizam o `booking_service`.

---

## Webhooks WhatsApp

O endpoint principal é:


POST /api/webhooks/whatsapp

Este endpoint recebe mensagens da Meta e delega o processamento para o `whatsapp_bot`.

---

# Services principais

## availability.py

Responsável por calcular disponibilidade.

Leva em conta:

- horários de funcionamento
- exceções
- marcações existentes
- duração dos serviços

Este service é utilizado por:

- booking_service
- endpoints de calendário

---

## booking_service.py

Este é o núcleo do sistema de marcações.

Responsável por:

- validar pedidos
- verificar disponibilidade
- criar marcações
- atualizar estado de marcações

Ele utiliza:

- availability
- supabase
- customer_service

---

## customer_service.py

Responsável por gestão de clientes.

Permite:

- encontrar cliente por telefone
- criar cliente automaticamente

---

## supabase.py

Wrapper do cliente Supabase.

Todas as queries à base de dados devem passar por aqui.

Isto centraliza o acesso aos dados.

---

## whatsapp_bot.py

Responsável por interpretar mensagens recebidas.

Fluxo:

1. Recebe mensagem do webhook
2. Prepara contexto
3. Consulta OpenAI
4. Decide ação (ex: marcar, cancelar)
5. Chama booking_service

---

## meta_sender.py

Responsável por enviar mensagens de volta ao cliente via WhatsApp.

---

# Autenticação

O frontend autentica utilizadores através do Supabase.

Depois do login, o frontend envia o token JWT no header:


Authorization: Bearer <token>

O backend valida esse token antes de permitir acesso às rotas admin.
