import {
  OnGatewayConnection,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import type { Server, Socket } from 'socket.io';

import { BetterAuthVerificationService } from '../auth/better-auth-verification.service.js';
import { UsersService } from '../auth/users.service.js';

/** Read when a browser connects, by which time `.env` is loaded. */
const allowedOrigins = () =>
  (process.env.CORS_ORIGINS ?? 'http://localhost:3001').split(',');

/**
 * Tells open apps that something changed. Each signed-in person has a room of
 * their own, chosen here from their verified session and never by the client.
 */
@WebSocketGateway({
  cors: {
    origin: (
      origin: string | undefined,
      done: (error: Error | null, allow?: boolean) => void,
    ) => done(null, !origin || allowedOrigins().includes(origin)),
  },
})
export class LiveGateway implements OnGatewayConnection {
  @WebSocketServer() private readonly server?: Server;

  constructor(
    private readonly verification: BetterAuthVerificationService,
    private readonly users: UsersService,
  ) {}

  async handleConnection(socket: Socket): Promise<void> {
    try {
      const { token } = socket.handshake.auth as { token?: unknown };
      if (typeof token !== 'string') throw new Error('No token');
      const identity = await this.verification.verify(`Bearer ${token}`);
      const user = await this.users.provisionUser(identity);
      if (user.isSuspended || user.providerState !== 'active') {
        throw new Error('Not allowed');
      }
      await socket.join(`user:${user.id}`);
    } catch {
      socket.disconnect(true);
    }
  }

  /** Only a hint to refresh: the database stays the source of truth. */
  emit(userId: string, event: string, payload: unknown): void {
    this.server?.to(`user:${userId}`).emit(event, payload);
  }
}
