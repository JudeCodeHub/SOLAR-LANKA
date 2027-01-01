import { Module } from '@nestjs/common';

import { AuthModule } from '../auth/auth.module.js';
import { CompaniesModule } from '../companies/companies.module.js';
import { PermissionsModule } from '../permissions/permissions.module.js';
import { CompanyMessagesController } from './company-messages.controller.js';
import { SavedRepliesController } from './saved-replies.controller.js';
import { SavedRepliesService } from './saved-replies.service.js';
import { MessagesService } from './messages.service.js';
import { MyMessagesController } from './my-messages.controller.js';
import { VisitRemindersService } from './visit-reminders.service.js';

@Module({
  imports: [AuthModule, CompaniesModule, PermissionsModule],
  controllers: [
    SavedRepliesController,
    CompanyMessagesController,
    MyMessagesController,
  ],
  providers: [SavedRepliesService, MessagesService, VisitRemindersService],
  exports: [MessagesService],
})
export class MessagesModule {}
