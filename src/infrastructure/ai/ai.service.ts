import { Injectable, Logger } from '@nestjs/common';
import { GoogleGenerativeAI } from '@google/generative-ai';
import { SecretsService } from '@config/secrets.service';
import { DatasetService } from './dataset.service';
import { LlamaService } from './llama.service';

@Injectable()
export class AiService {
  private readonly logger = new Logger(AiService.name);
  private genAI?: GoogleGenerativeAI;

  constructor(
    private readonly secrets: SecretsService,
    private readonly datasetService: DatasetService,
    private readonly llamaService: LlamaService,
  ) {
    const apiKey = this.secrets.aiApiKey;
    if (apiKey) {
      this.genAI = new GoogleGenerativeAI(apiKey);
    } else {
      this.logger.warn(
        'AI_API_KEY is not defined. Gemini features will be disabled unless Llama 3 is enabled.',
      );
    }
  }

  async generateDiagramCode(prompt: string, type: string): Promise<string> {
    if (this.secrets.useLlama) {
      this.logger.log(`Routing UML generation request to Llama 3: [${type}]`);
      return this.llamaService.generateDiagramCode(prompt, type);
    }

    if (!this.genAI) {
      throw new Error(
        'Gemini API is not initialized because AI_API_KEY is missing. ' +
          'Please define AI_API_KEY in your .env file or enable Llama 3 by setting USE_LLAMA=true.',
      );
    }

    try {
      const model = this.genAI.getGenerativeModel({
        model: 'gemini-1.5-flash',
      });

      const examples = this.datasetService.getExamples(type, 3, prompt);
      const examplesContext = examples
        .map((e) => `Prompt: ${e.prompt}\nCode:\n${e.mermaid}`)
        .join('\n\n');

      const fullPrompt = `
        Tu es un expert en conception logicielle et UML. 
        Ta mission est de convertir une description textuelle en code Mermaid.js valide.
        
        Type de diagramme demandé : ${type}
        
        Voici quelques exemples de référence pertinents :
        ${examplesContext}
        
        Consignes strictes :
        1. N'utilise que la syntaxe Mermaid.js officielle et correcte pour le type "${type}".
        2. Ne renvoie QUE le code du diagramme, sans aucun texte explicatif, avertissement, ni balises HTML avant ou après.
        3. Le code doit commencer directement par le mot-clé correspondant au type (ex: classDiagram, sequenceDiagram, erDiagram, usecaseDiagram, stateDiagram-v2).
        4. Ne mets pas le code dans des blocs markdown (comme \`\`\`mermaid ou \`\`\`). Retourne uniquement le texte brut du code Mermaid.
        
        Description utilisateur : 
        "${prompt}"
      `;

      const result = await model.generateContent(fullPrompt);
      const response = result.response;
      let code = response.text().trim();

      // Nettoyage si l'IA a inclus des blocs de code markdown malgré les consignes
      code = code
        .replace(/```mermaid/g, '')
        .replace(/```/g, '')
        .trim();

      return code;
    } catch (error) {
      const errMsg = error instanceof Error ? error.message : String(error);
      this.logger.error(`Erreur AI: ${errMsg}`);
      throw new Error("Impossible de générer le diagramme via l'IA.");
    }
  }
}
