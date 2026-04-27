import { Controller, Get, Param } from '@nestjs/common';
import { ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { LanguageService } from './language.service';

@ApiTags('Language')
@Controller('language')
export class LanguageController {
  constructor(private readonly languageService: LanguageService) {}

  @Get('supported')
  @ApiOperation({ summary: 'List supported languages' })
  getSupported() {
    return this.languageService.listSupported();
  }

  @Get(':language/:namespace')
  @ApiOperation({ summary: 'Get translation namespace bundle for a language' })
  @ApiParam({ name: 'language', example: 'es' })
  @ApiParam({ name: 'namespace', example: 'common' })
  getNamespace(@Param('language') language: string, @Param('namespace') namespace: string) {
    return this.languageService.getNamespace(language, namespace);
  }
}
