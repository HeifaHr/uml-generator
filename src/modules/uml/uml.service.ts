import { Injectable, NotFoundException } from '@nestjs/common';
import { UmlRepository } from './repositories/uml.repository';
import { GenerateUmlDto } from './dto/generate-uml.dto';
import { DiagramType, DiagramStatus } from '@prisma/client';
import { IUmlGenerator } from './interfaces/uml-generator.interface';
import { ClassDiagramGenerator } from './strategies/class-diagram.generator';
import { UseCaseGenerator } from './strategies/use-case.generator';
import { SequenceDiagramGenerator } from './strategies/sequence-diagram.generator';
import { ActivityDiagramGenerator } from './strategies/activity-diagram.generator';
import { AiDiagramGenerator } from './strategies/ai-diagram.generator';

@Injectable()
export class UmlService {
  private generators: Map<DiagramType, IUmlGenerator>;

  constructor(
    private readonly umlRepository: UmlRepository,
    private readonly classGenerator: ClassDiagramGenerator,
    private readonly useCaseGenerator: UseCaseGenerator,
    private readonly sequenceGenerator: SequenceDiagramGenerator,
    private readonly activityGenerator: ActivityDiagramGenerator,
    private readonly aiGenerator: AiDiagramGenerator,
  ) {
    this.generators = new Map<DiagramType, IUmlGenerator>([
      [DiagramType.CLASS, this.classGenerator],
      [DiagramType.USE_CASE, this.useCaseGenerator],
      [DiagramType.SEQUENCE, this.sequenceGenerator],
      [DiagramType.ACTIVITY, this.activityGenerator],
    ]);
  }

  async generateDiagram(userId: string, dto: GenerateUmlDto) {
    const type = dto.type || DiagramType.USE_CASE;
    
    // On essaie d'abord l'IA pour plus de précision si activé (par défaut ici)
    let generatedCode: string;
    let parsedData: any = {};

    try {
      generatedCode = await this.aiGenerator.generateCode(dto.text, type);
    } catch (error) {
      // Fallback sur les générateurs basés sur les règles (regex)
      const generator = this.generators.get(type) || this.useCaseGenerator;
      parsedData = generator.parse(dto.text);
      generatedCode = await generator.generateCode(parsedData);
    }

    return this.umlRepository.create({
      type,
      inputDescription: dto.text,
      parsedData,
      generatedCode,
      status: DiagramStatus.SUCCESS,
      user: { connect: { id: userId } },
    });
  }

  async getUserDiagrams(userId: string) {
    return this.umlRepository.findByUserId(userId);
  }

  async getDiagramById(id: string, userId: string) {
    const diagram = await this.umlRepository.findById(id);
    if (!diagram || diagram.userId !== userId) {
      throw new NotFoundException('Diagramme non trouvé');
    }
    return diagram;
  }

  async updateDiagramImage(id: string, userId: string, renderedUrl: string) {
    const diagram = await this.getDiagramById(id, userId);
    return this.umlRepository.update(diagram.id, { renderedUrl });
  }
}
