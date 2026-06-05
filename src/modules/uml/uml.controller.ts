import {
  Controller,
  Post,
  Get,
  Body,
  Param,
  UseGuards,
  UseInterceptors,
  UploadedFile,
  BadRequestException,
} from '@nestjs/common';
import { UmlService } from './uml.service';
import { JwtAuthGuard } from '@modules/auth/guards/jwt-auth.guard';
import { CurrentUser } from '@common/decorators/current-user.decorator';
import * as jwtPayload from '@modules/auth/interfaces/jwt-payload.interface';
import { GenerateUmlDto } from './dto/generate-uml.dto';
import {
  ApiTags,
  ApiBearerAuth,
  ApiOperation,
  ApiConsumes,
  ApiBody,
  ApiResponse,
} from '@nestjs/swagger';
import { FileInterceptor } from '@nestjs/platform-express';
import { diskStorage } from 'multer';
import { extname } from 'path';

import { ExportService } from './export.service';

@ApiTags('UML')
@ApiBearerAuth()
@Controller('uml')
@UseGuards(JwtAuthGuard)
export class UmlController {
  constructor(
    private readonly umlService: UmlService,
    private readonly exportService: ExportService,
  ) {}

  @Get(':id/export/:format')
  @ApiOperation({
    summary: 'Exporter un diagramme (png, svg, pdf)',
    description:
      'Envoie le code Mermaid à Kroki pour générer un fichier exportable.',
  })
  @ApiResponse({ status: 200, description: "URL de l'image générée renvoyée." })
  @ApiResponse({ status: 404, description: 'Diagramme non trouvé.' })
  async export(
    @CurrentUser() user: jwtPayload.JwtPayload,
    @Param('id') id: string,
    @Param('format') format: string,
  ) {
    const diagram = await this.umlService.getDiagramById(id, user.sub);
    const url = await this.exportService.getExportUrl(
      diagram.generatedCode || '',
      format,
    );
    return { url };
  }

  @Post('generate')
  @ApiOperation({
    summary: 'Générer du code Mermaid à partir de texte',
    description:
      "Utilise l'IA (Gemini) pour transformer une description textuelle en diagramme UML valide.",
  })
  @ApiResponse({
    status: 201,
    description: 'Code Mermaid généré et diagramme sauvegardé.',
  })
  async generate(
    @CurrentUser() user: jwtPayload.JwtPayload,
    @Body() dto: GenerateUmlDto,
  ) {
    return this.umlService.generateDiagram(user.sub, dto);
  }

  @Get('my-diagrams')
  @ApiOperation({ summary: 'Lister mes diagrammes' })
  @ApiResponse({
    status: 200,
    description: "Liste des diagrammes de l'utilisateur.",
  })
  async list(@CurrentUser() user: jwtPayload.JwtPayload) {
    return this.umlService.getUserDiagrams(user.sub);
  }

  @Get(':id')
  @ApiOperation({ summary: "Voir le détail d'un diagramme" })
  @ApiResponse({ status: 200, description: 'Détails complets du diagramme.' })
  @ApiResponse({ status: 404, description: 'Diagramme non trouvé.' })
  async get(
    @CurrentUser() user: jwtPayload.JwtPayload,
    @Param('id') id: string,
  ) {
    return this.umlService.getDiagramById(id, user.sub);
  }

  @Post(':id/image')
  @UseInterceptors(
    FileInterceptor('file', {
      storage: diskStorage({
        destination: './uploads/diagrams',
        filename: (req, file, callback) => {
          const uniqueSuffix =
            Date.now() + '-' + Math.round(Math.random() * 1e9);
          const ext = extname(file.originalname);
          callback(null, `uml-${uniqueSuffix}${ext}`);
        },
      }),
      fileFilter: (req, file, callback) => {
        if (!file.mimetype.match(/\/(jpg|jpeg|png|svg\+xml)$/)) {
          return callback(
            new BadRequestException(
              'Seuls les fichiers JPG, PNG et SVG sont acceptés',
            ),
            false,
          );
        }
        callback(null, true);
      },
    }),
  )
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        file: { type: 'string', format: 'binary' },
      },
    },
  })
  @ApiOperation({ summary: "Attacher l'image générée au diagramme" })
  async uploadImage(
    @Param('id') id: string,
    @CurrentUser() user: jwtPayload.JwtPayload,
    @UploadedFile() file: Express.Multer.File,
  ) {
    if (!file) {
      throw new BadRequestException('Image non fournie');
    }

    const imageUrl = `/uploads/diagrams/${file.filename}`;
    return this.umlService.updateDiagramImage(id, user.sub, imageUrl);
  }
}
