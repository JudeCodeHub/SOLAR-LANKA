import { Module } from '@nestjs/common';

import { AuthModule } from '../auth/auth.module.js';
import { SessionsController } from './sessions.controller.js';
import { SessionsService } from './sessions.service.js';
import { UsersController } from './users.controller.js';

@Module({
  imports: [AuthModule],
  controllers: [UsersController, SessionsController],
  providers: [SessionsService],
})
export class UsersModule {}
