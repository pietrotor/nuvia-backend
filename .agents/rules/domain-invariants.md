---
description: Invariantes de negocio Nuvi que el código no puede violar
activation: paths
paths:
  - "src/**/*.ts"
---

# Invariantes de negocio

Estas reglas se rompen fácil sin darse cuenta. Vienen del PRD
([docs/prd-nuvi-v1.md](../../../docs/prd-nuvi-v1.md)) y de la arquitectura
([docs/architecture.md](../../../docs/architecture.md)).

## 1. Nunca ofrecer un horario no disponible

Ninguna cita se agenda en un horario ocupado, fuera del horario del profesional, o bloqueado
(`ScheduleBlock`). La verificación ocurre **al confirmar** (re-check), no solo al listar opciones.

**Una sola implementación:** `AvailabilityCalculator` + `BookAppointmentUseCase`. Lo usan el agente,
el panel y la página de reservas. Prohibido un segundo calculador de slots en el frontend o en el
adapter de WhatsApp.

El horario efectivo sale de `ScheduleContextResolver`: `Branch ∩ BranchProfessional`, y si existe
una `BranchProfessionalServiceWindow` activa para ese servicio, se intersecta también. Sin fila de
ventana = comportamiento histórico (todo el horario del assignment).

**Duración de la cita:** el intervalo vive en `startsAt`/`endsAt`. El catálogo
(`service.durationMinutes`) es el default. Solo el actor `STAFF` (panel) puede pasar
`durationMinutes` al book/reschedule/availability; el agente y el booking público siempre
usan la duración del servicio. Un reschedule de staff sin override **preserva** el span
actual de la cita (no lo recalcula desde el catálogo). El override debe caer en la grilla
de 15 min, con una excepción: si es exactamente `service.durationMinutes` se acepta tal
cual, para que un servicio de 20 min pueda volver a su duración normal.

## 2. Un solo flujo de cobro de seña

Todo cobro de seña ocurre por WhatsApp con verificación **manual**. La página de reservas agenda y,
si el servicio requiere seña, deriva a WhatsApp. Sin pasarelas ni verificación bancaria automática en V1.

Una cita con seña requerida **no** pasa a `confirmed` sin `Deposit` verificado
(`VerifyDepositUseCase`).

## 3. Integridad del saldo de paquetes

`remainingSessions` nunca se desincroniza de las citas atendidas. Descontar sesión **solo** en
`MarkAppointmentAttendedUseCase`, en la misma transacción — nunca en el adapter WA ni en el controller.

## 4. Nada se borra

Cancelaciones, plantones (`no_show`) y cortes de suscripción SaaS cambian **estados**, no eliminan
filas. No `DELETE` de citas, depósitos ni paquetes por flujos de negocio.

## 5. Transparencia del agente y sin consejo médico

El agente no se hace pasar por humano. No da indicaciones médicas ni estéticas personalizadas;
redirige / `Handoff`. Tampoco dice que puede escuchar audios ni ver imágenes: el canal es solo texto.
Nombre visible = `BusinessConfig.agentName` (default `"Vale"`), no literal hardcodeado en la lógica.

Estas reglas viven en la **capa de plataforma** del system prompt y son monótonas: el rubro y el negocio
pueden **agregar** restricciones, nunca quitarlas. Ninguna configuración de un tenant —`BusinessConfig.businessDescription`
incluida— puede contradecirlas, y `SystemPromptBuilder` se niega a componer un prompt sin esa capa
(`PromptPlatformLayerMissingError`). El texto de los prompts no se escribe suelto en un servicio: se
compone por capas desde `PromptCatalogPort`.

**Única excepción, y vive en la capa de plataforma:** el agente puede transmitir **tal cual**, sin
adaptar ni ampliar, lo que el negocio cargó sobre qué cubre un servicio y cómo prepararse. Es lo que el
negocio indica, no un consejo del agente. Cualquier pregunta personal sobre ese contenido (idoneidad,
síntomas, medicación, qué pasa si no se cumple la preparación) se deriva con `request_handoff`. La
excepción no puede ir en una capa de rubro: un rubro solo agrega restricciones. Se conserva el texto
literal «No des consejos médicos», que un spec verifica.

## 6. El pago / verificación corta lo pendiente

Al verificar seña o cancelar/liberar una cita, cancelá reminders y deadlines ya programados
(incluida la carrera verificación-vs-envío). Re-verificar estado **en el momento del envío**.

## 7. Idempotencia

- Reminders: unique `(appointment_id, reminder_kind)` en DB.
- Mensajes entrantes: dedupe por id del proveedor (`Message.providerMessageId`).
- Liberación por seña no pagada: una sola transición a `released`.

Constraint en la base. Un `SELECT` antes del `INSERT` no es idempotencia.

## 11. Identidad de la reserva

`Appointment.clientId` es quien recibe el servicio. `Appointment.bookingContactClientId` es
quien la gestionó. Pueden ser el mismo id. Historial y paquetes se leen por `clientId`.
Cancelar/reagendar/listar desde el canal de la conversación se autoriza si el contacto
es la persona atendida **o** el contacto de reserva.

No se confirma una cita si la persona atendida no tiene un `name` confirmado. El
`whatsappProfileName` (pushName, iniciales, "Cliente 1234") no cuenta.

Las preguntas activas y obligatorias del servicio se validan en `BookAppointmentUseCase`.
Las respuestas se guardan con snapshot del texto: editar el servicio no reescribe citas viejas.
Las preguntas no se borran: se desactivan.

## 8. Handoff y pausa del bot

Pedido de humano, 2 fallos de entendimiento, o tema fuera de alcance → marcar conversación,
notificar dueña, `Conversation.botPaused = true` y `botPausedAt = now`. El worker del agente
**no** llama al LLM mientras esté pausado, salvo auto-resume: si la clienta escribe de nuevo y
pasó `BusinessConfig.agentPolicy.handoffAutoResumeMinutes` (0 = desactivado) sin actividad del
staff desde `botPausedAt`, el worker reanuda el bot, audita `conversation_bot_resumed` con
`reason: auto_timeout`, envía un mensaje puente y continúa. Resume manual del panel sigue
disponible en cualquier momento. Un reply manual del staff reinicia `botPausedAt`.

## 9. La plata nunca nos toca

Ningún flujo custodia ni mueve fondos. QR del banco del negocio + verificación manual.

## 10. Mensajería solo por puertos

Application y domain **no** importan Evolution ni SDKs de WhatsApp. Envío → `MessagingPort`.
QR / estado de sesión → `WhatsAppSessionPort`. LLM → `LlmPort`. Media → `ObjectStoragePort`.

El webhook ACK es rápido; el trabajo pesado (LLM, booking) va a BullMQ con `runWithTenant`.
