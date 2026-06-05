import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { UmlRepository } from './repositories/uml.repository';
import { GenerateUmlDto } from './dto/generate-uml.dto';
import { DiagramType, DiagramStatus } from '@prisma/client';
import { IUmlGenerator } from './interfaces/uml-generator.interface';
import { ClassDiagramGenerator } from './strategies/class-diagram.generator';
import { UseCaseGenerator } from './strategies/use-case.generator';
import { SequenceDiagramGenerator } from './strategies/sequence-diagram.generator';
import { ActivityDiagramGenerator } from './strategies/activity-diagram.generator';
import { ErDiagramGenerator } from './strategies/er-diagram.generator';
import { AiDiagramGenerator } from './strategies/ai-diagram.generator';
import { MermaidValidatorService } from './mermaid-validator.service';

@Injectable()
export class UmlService {
  private readonly logger = new Logger(UmlService.name);
  private generators: Map<DiagramType, IUmlGenerator>;

  constructor(
    private readonly umlRepository: UmlRepository,
    private readonly classGenerator: ClassDiagramGenerator,
    private readonly useCaseGenerator: UseCaseGenerator,
    private readonly sequenceGenerator: SequenceDiagramGenerator,
    private readonly activityGenerator: ActivityDiagramGenerator,
    private readonly erGenerator: ErDiagramGenerator,
    private readonly aiGenerator: AiDiagramGenerator,
    private readonly validator: MermaidValidatorService,
  ) {
    this.generators = new Map<DiagramType, IUmlGenerator>([
      [DiagramType.CLASS, this.classGenerator],
      [DiagramType.USE_CASE, this.useCaseGenerator],
      [DiagramType.SEQUENCE, this.sequenceGenerator],
      [DiagramType.ACTIVITY, this.activityGenerator],
      [DiagramType.ER, this.erGenerator],
    ]);
  }

  async generateDiagram(userId: string, dto: GenerateUmlDto) {
    const type = dto.type || DiagramType.USE_CASE;

    let generatedCode: string;
    let parsedData: Record<string, unknown> = {};
    let status = DiagramStatus.SUCCESS;

    try {
      // 1. Try AI generation (primary path)
      generatedCode = await this.aiGenerator.generateCode(dto.text, type);

      // 2. Cleanup + validate
      generatedCode = this.validator.cleanup(generatedCode);
      const result = this.validator.validate(generatedCode, type);

      if (!result.valid) {
        this.logger.warn(
          `AI output failed validation for [${type}]: ${result.errors.join('; ')}`,
        );

        // 3. Retry once with explicit correction hint
        try {
          const retryCode = await this.aiGenerator.generateCode(
            `${dto.text}\n\nIMPORTANT: Le code Mermaid DOIT commencer par le mot-clé du diagramme. Ne pas inclure de blocs markdown.`,
            type,
          );
          const cleaned = this.validator.cleanup(retryCode);
          const retryResult = this.validator.validate(cleaned, type);

          if (retryResult.valid) {
            generatedCode = cleaned;
            this.logger.log('AI retry succeeded after validation failure.');
          } else {
            // Fallback to rule-based generator
            this.logger.warn('AI retry also failed. Falling back to rule-based generator.');
            const generator = this.generators.get(type) || this.useCaseGenerator;
            parsedData = generator.parse(dto.text) as Record<string, unknown>;
            generatedCode = await generator.generateCode(
              parsedData as never,
            );
          }
        } catch {
          const generator = this.generators.get(type) || this.useCaseGenerator;
          parsedData = generator.parse(dto.text) as Record<string, unknown>;
          generatedCode = await generator.generateCode(parsedData as never);
        }
      }
    } catch {
      // AI completely unavailable — use rule-based generator
      this.logger.warn(`AI unavailable for [${type}], using rule-based fallback.`);
      const generator = this.generators.get(type) || this.useCaseGenerator;
      parsedData = generator.parse(dto.text) as Record<string, unknown>;
      generatedCode = await generator.generateCode(parsedData as never);
    }

    return this.umlRepository.create({
      type,
      inputDescription: dto.text,
      parsedData: parsedData as unknown as undefined,
      generatedCode,
      status,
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

