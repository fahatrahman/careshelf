import { Global, Module } from '@nestjs/common';
import { AuthGuard, SessionLoader } from './auth';
import { AuditService } from './audit.service';

@Global()
@Module({ providers: [SessionLoader, AuthGuard, AuditService], exports: [SessionLoader, AuthGuard, AuditService] })
export class CommonModule {}
