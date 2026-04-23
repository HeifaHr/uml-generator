import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import * as fs from 'fs/promises';
import { join } from 'path';

export interface DatasetEntry {
  prompt: string;
  type: string;
  mermaid: string;
}

@Injectable()
export class DatasetService implements OnModuleInit {
  private readonly logger = new Logger(DatasetService.name);
  private dataset: DatasetEntry[] = [];
  private readonly datasetPath = join(process.cwd(), 'dataset.json');

  async onModuleInit() {
    await this.loadDataset();
  }

  async loadDataset() {
    try {
      const data = await fs.readFile(this.datasetPath, 'utf8');
      this.dataset = JSON.parse(data);
      this.logger.log(`Dataset chargé : ${this.dataset.length} entrées`);
    } catch (error) {
      this.logger.warn('Aucun fichier dataset.json trouvé. Création d\'un exemple...');
      await this.createInitialDataset();
    }
  }

  getExamples(type?: string, limit: number = 3): DatasetEntry[] {
    const filtered = type 
      ? this.dataset.filter(e => e.type === type)
      : this.dataset;
    return filtered.slice(0, limit);
  }

  async addEntry(entry: DatasetEntry) {
    this.dataset.push(entry);
    await this.saveDataset();
  }

  private async saveDataset() {
    await fs.writeFile(this.datasetPath, JSON.stringify(this.dataset, null, 2));
  }

  private async createInitialDataset() {
    const initial: DatasetEntry[] = [
      {
        prompt: "Créer un diagramme de classe pour un système de gestion de bibliothèque avec Livre, Auteur et Emprunteur.",
        type: "CLASS",
        mermaid: "classDiagram\n    class Livre\n    class Auteur\n    class Emprunteur\n    Livre --> Auteur : écrit par\n    Emprunteur --> Livre : emprunte"
      },
      {
        prompt: "Diagramme de cas d'utilisation pour une banque : le client retire de l'argent et consulte son solde.",
        type: "USE_CASE",
        mermaid: "useCaseDiagram\n    actor Client\n    usecase \"Retirer argent\"\n    usecase \"Consulter solde\"\n    Client --> \"Retirer argent\"\n    Client --> \"Consulter solde\""
      }
    ];
    this.dataset = initial;
    await this.saveDataset();
  }
}
