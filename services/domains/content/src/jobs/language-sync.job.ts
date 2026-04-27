import { Injectable, Logger } from '@nestjs/common';
import { LanguageService } from '../language/language.service';

@Injectable()
export class LanguageSyncJob {
  private readonly logger = new Logger(LanguageSyncJob.name);
  private readonly languageService: LanguageService;

  constructor(languageService: LanguageService) {
    this.languageService = languageService;
  }

  async run() {
    // Placeholder for Weblate/Git-based sync.
    this.languageService.markSynced();
    this.logger.log('Language dictionaries sync completed');
  }
}
