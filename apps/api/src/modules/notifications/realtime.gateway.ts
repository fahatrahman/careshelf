import { Logger } from '@nestjs/common';
import { OnGatewayConnection, WebSocketGateway, WebSocketServer } from '@nestjs/websockets';
import type { Server, Socket } from 'socket.io';
import { verifySocketToken } from '../../common/auth';
import { env } from '../../configuration/env';

/** Live delivery of chat messages and notifications. Clients authenticate with a short-lived signed token. */
@WebSocketGateway({ cors: { origin: [env.WEB_URL, 'http://localhost:3000'], credentials: true } })
export class RealtimeGateway implements OnGatewayConnection {
  private readonly logger = new Logger('Realtime');
  @WebSocketServer() server: Server;

  handleConnection(client: Socket) {
    const userId = verifySocketToken(String(client.handshake.auth?.token ?? ''));
    if (!userId) {
      client.disconnect(true);
      return;
    }
    client.join(`user:${userId}`);
  }

  toUser(userId: string, event: string, payload: unknown) {
    this.server?.to(`user:${userId}`).emit(event, payload);
  }
}
