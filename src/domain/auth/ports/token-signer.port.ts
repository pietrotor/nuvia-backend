import { Role } from '@domain/users/value-objects/role.vo';

export interface AuthTokenPayload {
  sub: string;
  tenantId: string | null;
  role: Role;
  // Present on tokens issued by @nestjs/jwt; used to revoke sessions after a
  // password reset when the user has passwordChangedAt set.
  iat?: number;
}

export interface TokenSignerPort {
  sign(payload: AuthTokenPayload): string;
}

export const TOKEN_SIGNER_PORT = 'TokenSignerPort';
