import { IsString, MaxLength, MinLength } from 'class-validator';

export class WebGateVerifyDto {
  @IsString()
  @MinLength(20)
  @MaxLength(2048)
  ticket!: string;
}
