import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { hash } from 'bcrypt';
import { CreateUserDto } from './dto/create-user.dto';
import { UserResponseDto } from './dto/user-response.dto';
import type { Role } from './schemas/user.schema';
import { UsersRepository } from './users.repository';

const BCRYPT_COST = 12;
const DUPLICATE_KEY_ERROR_CODE = 11000;

export interface UserCredentials {
  id: string;
  role: Role;
  passwordHash: string;
}

function isDuplicateKeyError(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    error.code === DUPLICATE_KEY_ERROR_CODE
  );
}

@Injectable()
export class UsersService {
  constructor(private readonly usersRepository: UsersRepository) {}

  async create(dto: CreateUserDto): Promise<UserResponseDto> {
    const passwordHash = await hash(dto.password, BCRYPT_COST);

    try {
      const user = await this.usersRepository.create({
        email: dto.email,
        passwordHash,
        role: 'user',
      });

      return {
        id: user.id,
        email: user.email,
        role: user.role,
        createdAt: user.createdAt,
      };
    } catch (error) {
      if (isDuplicateKeyError(error)) {
        throw new ConflictException(
          'Cette adresse courriel est déjà utilisée.',
        );
      }
      throw error;
    }
  }

  async findById(id: string): Promise<UserResponseDto> {
    const user = await this.usersRepository.findById(id);

    if (!user) {
      throw new NotFoundException("Ce compte n'existe plus.");
    }

    return {
      id: user.id,
      email: user.email,
      role: user.role,
      createdAt: user.createdAt,
    };
  }

  async findRoleById(id: string): Promise<Role | null> {
    const user = await this.usersRepository.findById(id);
    return user ? user.role : null;
  }

  async findCredentialsByEmail(email: string): Promise<UserCredentials | null> {
    const user = await this.usersRepository.findByEmailWithPasswordHash(email);

    if (!user) {
      return null;
    }

    return { id: user.id, role: user.role, passwordHash: user.passwordHash };
  }
}
