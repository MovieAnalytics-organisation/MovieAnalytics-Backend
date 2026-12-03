import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { compare } from 'bcrypt';
import { UsersService } from '../users/users.service';
import type { JwtPayload } from './auth.types';
import { CreateTokenDto } from './dto/create-token.dto';
import { TokenResponseDto } from './dto/token-response.dto';

const DUMMY_PASSWORD_HASH =
  '$2b$12$n01mUom8YWlktD.ytoIo.udpYs8jGgrUQNapfOKyptc2Ps87V4P5a';

@Injectable()
export class AuthService {
  constructor(
    private readonly usersService: UsersService,
    private readonly jwtService: JwtService,
  ) {}

  async createToken(dto: CreateTokenDto): Promise<TokenResponseDto> {
    const credentials = await this.usersService.findCredentialsByEmail(
      dto.email,
    );

    const passwordMatches = await compare(
      dto.password,
      credentials?.passwordHash ?? DUMMY_PASSWORD_HASH,
    );

    if (!credentials || !passwordMatches) {
      throw new UnauthorizedException('Courriel ou mot de passe invalide.');
    }

    const payload: JwtPayload = { sub: credentials.id, role: credentials.role };
    const accessToken = await this.jwtService.signAsync(payload);
    const { iat, exp } = this.jwtService.decode<{ iat: number; exp: number }>(
      accessToken,
    );

    return { accessToken, tokenType: 'Bearer', expiresIn: exp - iat };
  }
}
