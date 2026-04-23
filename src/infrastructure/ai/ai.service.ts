import { Injectable, Logger } from '@nestjs/common';
import { GoogleGenerativeAI } from '@google/generative-ai';
import { SecretsService } from '@config/secrets.service';
import { DatasetService } from './dataset.service';

@Injectable()
export class AiService {
  private readonly logger = new Logger(AiService.name);
  private genAI: GoogleGenerativeAI;

  constructor(
    private readonly secrets: SecretsService,
    private readonly datasetService: DatasetService,
  ) {
    this.genAI = new GoogleGenerativeAI(this.secrets.aiApiKey);
  }

  async generateDiagramCode(prompt: string, type: string): Promise<string> {
    try {
      const model = this.genAI.getGenerativeModel({ model: "gemini-1.5-flash" });

      const examples = this.datasetService.getExamples(type);
      const examplesContext = examples.map(e => `Prompt: ${e.prompt}\nCode: ${e.mermaid}`).join('\n\n');

      const fullPrompt = `
        Tu es un expert en conception logicielle et UML. 
        Ta mission est de convertir une description textuelle en code Mermaid.js valide.
        
        Type de diagramme demandé : ${type}
        
        Voici quelques exemples de référence :
        ${examplesContext}
        
        N'utilise que la syntaxe Mermaid.js officielle.
        Ne renvoie QUE le code du diagramme, sans texte explicatif avant ou après.
        Le code doit commencer par le mot-clé correspondant au type (ex: classDiagram, sequenceDiagram, etc.).
        
        Description utilisateur : 
        "${prompt}"
      `;

      const result = await model.generateContent(fullPrompt);
      const response = await result.response;
      let code = response.text().trim();

      // Nettoyage si l'IA a inclus des blocs de code markdown
      code = code.replace(/```mermaid/g, '').replace(/```/g, '').trim();

      return code;
    } catch (error) {
      this.logger.error(`Erreur AI: ${error.message}`);
      throw new Error("Impossible de générer le diagramme via l'IA.");
    }
  }
}
