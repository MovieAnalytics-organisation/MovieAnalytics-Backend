import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsByteLength, IsEmail, IsNotEmpty, IsString } from 'class-validator';

export class CreateTokenDto {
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
    description: 'Mot de passe du compte',
    example: 'MotDePasse123',
    format: 'password',
  })
  @IsString({ message: 'Le mot de passe doit être une chaîne de caractères.' })
  @IsNotEmpty({ message: 'Le mot de passe est obligatoire.' })
  @IsByteLength(0, 72, {
    message:
      'Le mot de passe doit contenir au plus 72 octets (une lettre accentuée compte pour 2 octets).',
  })
  password: string;
}
