import { AUTH_PROVIDER, type AuthProvider } from '@toolbox/contracts';
import { IsIn, IsString, Length } from 'class-validator';

export class LoginDto {
  @IsIn(Object.values(AUTH_PROVIDER))
  provider!: AuthProvider;

  @IsString()
  @Length(1, 512)
  code!: string;
}
