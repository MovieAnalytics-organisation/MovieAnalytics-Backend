import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { IS_PUBLIC_KEY } from '../../common/decorators/public.decorator';
import { ROLES } from '../../users/schemas/user.schema';
import { UsersService } from '../../users/users.service';
import type { AuthenticatedRequest, JwtPayload } from '../auth.types';

const BEARER_PATTERN = /^Bearer\s+(\S+)$/i;
const OBJECT_ID_PATTERN = /^[0-9a-f]{24}$/i;

function isValidPayload(payload: unknown): payload is JwtPayload {
  if (typeof payload !== 'object' || payload === null) {
    return false;
  }

  const { sub, role } = payload as Partial<Record<keyof JwtPayload, unknown>>;

  return (
    typeof sub === 'string' &&
    OBJECT_ID_PATTERN.test(sub) &&
    typeof role === 'string' &&
    (ROLES as readonly string[]).includes(role)
  );
}

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly jwtService: JwtService,
    private readonly reflector: Reflector,
    private readonly usersService: UsersService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean | undefined>(
      IS_PUBLIC_KEY,
      [context.getHandler(), context.getClass()],
    );

    if (isPublic) {
      return true;
    }

    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const token = BEARER_PATTERN.exec(request.headers.authorization ?? '')?.[1];

    if (!token) {
      throw new UnauthorizedException('Jeton manquant, invalide ou expiré.');
    }

    let payload: unknown;

    try {
      payload = await this.jwtService.verifyAsync(token, {
        algorithms: ['HS256'],
      });
    } catch {
      throw new UnauthorizedException('Jeton manquant, invalide ou expiré.');
    }

    if (!isValidPayload(payload)) {
      throw new UnauthorizedException('Jeton manquant, invalide ou expiré.');
    }

    const currentRole = await this.usersService.findRoleById(payload.sub);

    if (!currentRole) {
      throw new UnauthorizedException('Jeton manquant, invalide ou expiré.');
    }

    request.user = { userId: payload.sub, role: currentRole };
    return true;
  }
}
