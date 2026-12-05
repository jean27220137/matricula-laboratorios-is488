import type { DurableObjectState, WebSocket } from '@cloudflare/workers-types';
import type { DoEnrollRequest, DoEnrollResponse, WsMessage } from '../types';

/**
 * GroupSlot — árbitro atómico de cupos por grupo de laboratorio.
 *
 * Una instancia por grupo, nombrada "group-{groupId}".
 * El event loop single-threaded de Cloudflare garantiza que las requests
 * concurrentes se encolen. blockConcurrencyWhile() hace el check-decrement
 * atómico. Zero-oversell garantizado matemáticamente (ADR-01).
 *
 * También gestiona conexiones WebSocket via Hibernation API para
 * transmitir cambios de cupo en tiempo real sin consumir compute en idle.
 */
export class GroupSlot implements DurableObject {
  private state: DurableObjectState;

  constructor(state: DurableObjectState) {
    this.state = state;
    // Hibernation: restaurar estado del storage al despertar
    this.state.setWebSocketAutoResponse(
      new WebSocketRequestResponsePair('{"type":"PING"}', '{"type":"PONG"}')
    );
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);

    // WebSocket upgrade — el cliente se suscribe a updates de cupos
    if (request.headers.get('Upgrade') === 'websocket') {
      return this.handleWebSocket(request);
    }

    switch (url.pathname) {
      case '/init':    return this.handleInit(request);
      case '/enroll':  return this.handleEnroll(request);
      case '/release': return this.handleRelease(request);
      case '/slots':   return this.handleSlots();
      case '/ping':    return new Response('pong', { status: 200 });
      default:         return new Response('Not found', { status: 404 });
    }
  }

  // Inicializar el DO con max_slots desde D1 (llamado al crear el grupo)
  private async handleInit(request: Request): Promise<Response> {
    const { maxSlots } = await request.json<{ maxSlots: number }>();
    await this.state.blockConcurrencyWhile(async () => {
      await this.state.storage.put('max_slots', maxSlots);
      await this.state.storage.put('slots_available', maxSlots);
    });
    return Response.json({ ok: true, slotsAvailable: maxSlots });
  }

  // Reserva atómica de un cupo — sección crítica del sistema
  private async handleEnroll(request: Request): Promise<Response> {
    const { studentId } = await request.json<DoEnrollRequest>();

    const result = await this.state.blockConcurrencyWhile(async (): Promise<DoEnrollResponse> => {
      const slots = (await this.state.storage.get<number>('slots_available')) ?? 0;

      if (slots <= 0) {
        return { enrolled: false, slotsAvailable: 0, error: 'NO_SLOTS' };
      }

      const newSlots = slots - 1;
      await this.state.storage.put('slots_available', newSlots);

      return { enrolled: true, slotsAvailable: newSlots };
    });

    if (result.enrolled) {
      this.broadcast({ type: 'SLOT_UPDATE', groupId: this.getGroupId(), slotsAvailable: result.slotsAvailable });
    }

    return Response.json(result, { status: result.enrolled ? 200 : 409 });
  }

  // Liberar un cupo atómicamente (en retiro de matrícula)
  private async handleRelease(_request: Request): Promise<Response> {
    const newSlots = await this.state.blockConcurrencyWhile(async () => {
      const slots = (await this.state.storage.get<number>('slots_available')) ?? 0;
      const max = (await this.state.storage.get<number>('max_slots')) ?? slots + 1;
      const updated = Math.min(slots + 1, max);
      await this.state.storage.put('slots_available', updated);
      return updated;
    });

    this.broadcast({ type: 'SLOT_UPDATE', groupId: this.getGroupId(), slotsAvailable: newSlots });

    return Response.json({ slotsAvailable: newSlots });
  }

  // Consultar cupos disponibles sin modificar estado
  private async handleSlots(): Promise<Response> {
    const slots = (await this.state.storage.get<number>('slots_available')) ?? 0;
    return Response.json({ slotsAvailable: slots });
  }

  // WebSocket Hibernation API — sin compute en idle
  private handleWebSocket(_request: Request): Response {
    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair) as [WebSocket, WebSocket];

    this.state.acceptWebSocket(server);

    return new Response(null, { status: 101, webSocket: client });
  }

  // Evento de mensaje WebSocket (Hibernation API)
  async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer): Promise<void> {
    if (typeof message === 'string') {
      try {
        const data = JSON.parse(message);
        if (data.type === 'SUBSCRIBE') {
          const slots = (await this.state.storage.get<number>('slots_available')) ?? 0;
          ws.send(JSON.stringify({ type: 'SLOT_UPDATE', groupId: this.getGroupId(), slotsAvailable: slots }));
        }
      } catch {
        // Ignorar mensajes malformados
      }
    }
  }

  // Evento de cierre de WebSocket (Hibernation API)
  async webSocketClose(ws: WebSocket, code: number): Promise<void> {
    ws.close(code);
  }

  // Broadcast a todos los clientes WebSocket conectados
  private broadcast(msg: WsMessage): void {
    const payload = JSON.stringify(msg);
    for (const ws of this.state.getWebSockets()) {
      try {
        ws.send(payload);
      } catch {
        // Cliente desconectado — ignorar
      }
    }
  }

  // Extraer groupId del nombre del DO (ej. "group-42" → 42)
  private getGroupId(): number {
    const id = this.state.id.name ?? '';
    return parseInt(id.replace('group-', ''), 10) || 0;
  }
}
