import { IsNotEmpty, IsString, IsEnum, IsOptional } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { DiagramType } from '@prisma/client';

export class GenerateUmlDto {
  @ApiProperty({
    example: 'Un client peut passer une commande de livres.',
    description:
      'Description textuelle du diagramme à générer en langage naturel.',
  })
  @IsString()
  @IsNotEmpty()
  text: string;

  @ApiProperty({
    enum: DiagramType,
    default: DiagramType.USE_CASE,
    description:
      'Le type de diagramme UML souhaité (CLASS, USE_CASE, SEQUENCE, etc.)',
  })
  @IsEnum(DiagramType)
  @IsOptional()
  type?: DiagramType;
}
