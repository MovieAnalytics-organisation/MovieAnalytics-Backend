import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsByteLength, IsEmail, IsString, MinLength } from 'class-validator';

export class CreateUserDto {
  @ApiProperty({
    description:
      'Adresse courriel du compte (mise en minuscules, sans espaces autour)',
    example: 'marie.tremblay@exemple.com',
  })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsEmail({}, { message: "L'adresse courriel est invalide." })
  email: string;

  @ApiProperty({
    description:
      'Mot de passe en clair, jamais conservé tel quel : au moins 8 caractères et au plus 72 octets (une lettre accentuée compte pour 2 octets)',
    example: 'MotDePasse123',
    minLength: 8,
    maxLength: 72,
    format: 'password',
  })
  @IsString({ message: 'Le mot de passe doit être une chaîne de caractères.' })
  @MinLength(8, {
    message: 'Le mot de passe doit contenir au moins 8 caractères.',
  })
  @IsByteLength(0, 72, {
    message:
      'Le mot de passe doit contenir au plus 72 octets (une lettre accentuée compte pour 2 octets).',
  })
  password: string;
}
