# Architecture – Krondle Backend 

## Objetivo
Backend para automatizar marcações via WhatsApp com:
- Conversa natural (LLM)
- Regras de disponibilidade (staff/service/horários/buffer)
- Persistência (Supabase)

## Pastas (sugestão)
app/
  main.py
  config.py
  routes/
    webhooks.py
    booking.py
    admin.py
  services/
    supabase.py
    meta.py
    meta_sender.py
    datetime_utils.py
    availability.py
    booking_service.py
    whatsapp_bot.py
  prompts/
    krondle_assistant_promptV3.txt

docs/
  ARCHITECTURE.md
  RUNBOOK.md
  ENV.md (opcional)

## Responsabilidades por módulo

### app/main.py
- Cria FastAPI app
- Carrega env cedo
- Configura CORS
- Regista routers (webhooks/booking/admin)

### routes/webhooks.py
- Recebe eventos do WhatsApp Cloud
- Deduplica mensagens repetidas (janela curta)
- Debounce para juntar várias mensagens numa “interação”
- Chama `services.whatsapp_bot.handle_incoming_message`
- Envia resposta via `services.meta_sender.send_text`

### services/whatsapp_bot.py
- Constrói contexto para o LLM (hora local do negócio, staff disponível, etc.)
- Mantém memória simples (RAM) por número
- Extrai `BOOKING_JSON` do output quando aplicável
- Chama `booking_service.create_booking_from_request`
- Gere sugestões pendentes (ex.: “consigo às 12:30, queres?”)

### services/booking_service.py
- Lógica central de booking (resolve serviço, resolve staff, verifica conflitos, sugere alternativas, cria appointment)
- Converte local (naive) → UTC para persistir
- Regras atuais:
  - Status: confirmed/cancelled
  - Buffer entra em disponibilidade, não entra em ends_at

### routes/booking.py
- Endpoints usados pela webapp (availability, list appointments, create appointment, etc.)
- Deve delegar lógica para `booking_service` e/ou `availability` (evitar duplicação)

### services/availability.py
- Gera slots livres para um dia, com working spans e blocks (appointments/exceptions)

### services/meta.py + meta_sender.py
- Integração com WhatsApp Cloud API (Meta Graph)
- meta_sender trata logs e erros num wrapper único

### services/supabase.py
- Instancia cliente supabase
- (Opcional) wrappers de queries comuns

### services/datetime_utils.py
- Funções canónicas de parse de datas e timezone
- Evita duplicar parse_day / parse_utc / to_utc_z em vários sítios

## Fluxos

### Fluxo A – Conversa WhatsApp
1. Meta chama `POST /api/webhooks/whatsapp`
2. `webhooks.py` dedupe + debounce
3. `handle_incoming_message(sender, aggregated_text)`
4. `whatsapp_bot.py` chama OpenAI
5. Se existir `BOOKING_JSON`, passa para `booking_service`
6. `booking_service` cria appointment no Supabase
7. `meta_sender` envia resposta ao WhatsApp

### Fluxo B – WebApp / Gestão
1. FE chama `/api/...`
2. booking/admin routes devolvem dados formatados para UI
3. Persistência via Supabase

## Trade-offs atuais (conscientes)
- Memória e debounce em RAM: ok para dev e 1 processo. Para escalar, trocar para Redis e idempotência por message_id.
- Regras de horário fixas (08:00–18:00) ainda estão em código: migrar para BD quando o modelo multi-business estiver completo.
