import {
  Injectable,
  NestInterceptor,
  ExecutionContext,
  CallHandler,
  Logger,
} from '@nestjs/common';
import { Observable } from 'rxjs';
import { tap } from 'rxjs/operators';
import { AuditService } from '@modules/audit/audit.service';
import { JwtPayload } from '@modules/auth/interfaces/jwt-payload.interface';

@Injectable()
export class AuditInterceptor implements NestInterceptor {
  private readonly logger = new Logger(AuditInterceptor.name);

  constructor(private readonly auditService: AuditService) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
    const request = context.switchToHttp().getRequest();
    const { method, url, body, user } = request;

    // On ne loggue que les mutations (POST, PATCH, DELETE)
    if (!['POST', 'PATCH', 'DELETE'].includes(method)) {
      return next.handle();
    }

    return next.handle().pipe(
      tap(async (response) => {
        try {
          const userPayload = user as JwtPayload;
          if (userPayload) {
            const action = `${method} ${url}`;
            const targetEntity = this.extractEntity(url);
            const targetId = response?.id || body?.id || null;
            
            await this.auditService.log(
              userPayload.sub,
              action,
              targetEntity,
              targetId,
              {
                statusCode: context.switchToHttp().getResponse().statusCode,
                ip: request.ip,
                userAgent: request.headers['user-agent'],
              }
            );
          }
        } catch (error) {
          this.logger.error(`Erreur lors de l'audit: ${error.message}`);
        }
      }),
    );
  }

  private extractEntity(url: string): string {
    const parts = url.split('/');
    // Exemple : /api/users/profile -> users
    return parts[2] || 'unknown';
  }
}
