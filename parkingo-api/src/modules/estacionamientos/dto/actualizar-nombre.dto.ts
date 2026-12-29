import { IsString, MinLength } from 'class-validator';
export class ActualizarNombreDto {
  @IsString() @MinLength(3) nombre: string;
}
