import { Controller, Post, Body, Get, UseGuards } from '@nestjs/common';
import { DatasetService, DatasetEntry } from './dataset.service';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { JwtAuthGuard } from '@modules/auth/guards/jwt-auth.guard';
import { RolesGuard } from '@modules/auth/guards/roles.guard';
import { Roles } from '@common/decorators/roles.decorator';
import { Role } from '@prisma/client';

@ApiTags('AI-Dataset')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.ADMIN)
@Controller('ai/dataset')
export class DatasetController {
  constructor(private readonly datasetService: DatasetService) {}

  @Get()
  @ApiOperation({ summary: 'Récupérer les exemples du dataset' })
  async getDataset() {
    return this.datasetService.getExamples();
  }

  @Post()
  @ApiOperation({ summary: 'Ajouter une entrée au dataset' })
  async addEntry(@Body() entry: DatasetEntry) {
    await this.datasetService.addEntry(entry);
    return { message: 'Entrée ajoutée avec succès' };
  }

  @Post('reload')
  @ApiOperation({ summary: 'Recharger le dataset depuis le fichier' })
  async reload() {
    await this.datasetService.loadDataset();
    return { message: 'Dataset rechargé' };
  }
}
