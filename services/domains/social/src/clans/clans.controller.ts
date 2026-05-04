import {
    Body,
    Controller,
    Delete,
    Get,
    Logger,
    Param,
    Patch,
    Post,
    Query,
    Req,
} from '@nestjs/common';
import { ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { Request } from 'express';
  import { resolveOptionalActorIdFromRequest, resolveRequiredActorIdFromRequest } from '../common/auth-context.util';
import { StructuredLogger, createLogEntry } from '../structured-logger';
import { CreateClanDto, UpdateClanDto } from './clans.dto';
import { ClansService } from './clans.service';

@ApiTags('Clans')
@Controller('social/clans')
export class ClansController {
  private readonly logger = new Logger(ClansController.name);
  private readonly structuredLogger = new StructuredLogger();

  constructor(private readonly clansService: ClansService) {}

  private resolveActorId(req: Request): string {
    return resolveRequiredActorIdFromRequest(req, this.logger, 'clans');
  }

  private generateCorrelationId(): string {
    return `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
  }

  /** GET /social/clans  — Browse public clans */
  @Get()
  @ApiOperation({ summary: 'Browse public clans' })
  @ApiQuery({ name: 'page', required: false })
  @ApiQuery({ name: 'limit', required: false })
  async getPublicClans(@Query('page') page?: string, @Query('limit') limit?: string) {
    return this.clansService.getPublicClans(Number(page ?? 1), Number(limit ?? 20));
  }

  /** GET /social/clans/status  — Clan domain status */
  @Get('status')
  @ApiOperation({ summary: 'Clan domain status' })
  getStatus() {
    return this.clansService.getStatus();
  }

  /** GET /social/clans/me  — My clan membership */
  @Get('me')
  @ApiOperation({ summary: 'Get my current clan membership' })
  async getMyClans(@Req() req: Request) {
    const actorId = this.resolveActorId(req);
    return this.clansService.getMyClans(actorId);
  }

  /** GET /social/clans/slug/:slug  — Get clan by slug */
  @Get('slug/:slug')
  @ApiOperation({ summary: 'Get clan by slug' })
  async getClanBySlug(@Req() req: Request, @Param('slug') slug: string) {
    const actorId = resolveOptionalActorIdFromRequest(req, this.logger, 'clans');
    return this.clansService.getClanBySlug(slug, actorId);
  }

  /** GET /social/clans/:id  — Get clan by id */
  @Get(':id')
  @ApiOperation({ summary: 'Get clan by id' })
  async getClanById(@Req() req: Request, @Param('id') id: string) {
    const actorId = resolveOptionalActorIdFromRequest(req, this.logger, 'clans');
    return this.clansService.getClanById(id, actorId);
  }

  /** GET /social/clans/:id/members  — List clan members */
  @Get(':id/members')
  @ApiOperation({ summary: 'List clan members' })
  @ApiQuery({ name: 'page', required: false })
  @ApiQuery({ name: 'limit', required: false })
  async getClanMembers(
    @Param('id') id: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return { data: await this.clansService.getClanMembers(id, Number(page ?? 1), Number(limit ?? 50)) };
  }

  /** POST /social/clans  — Create a clan */
  @Post()
  @ApiOperation({ summary: 'Create a clan' })
  async createClan(@Req() req: Request, @Body() dto: CreateClanDto) {
    const actorId = this.resolveActorId(req);
    const correlationId = (req.headers['x-correlation-id'] as string) || this.generateCorrelationId();

    try {
      this.structuredLogger.log(
        createLogEntry('clan_create', 'initiated', actorId, {
          correlationId,
          resource: 'clan',
          details: { name: dto.name },
        }),
      );

      const result = await this.clansService.createClan(actorId, dto);

      this.structuredLogger.log(
        createLogEntry('clan_create', 'completed', actorId, {
          correlationId,
          resource: 'clan',
          resourceId: result.id,
          details: { name: result.name, slug: result.slug },
        }),
      );

      return result;
    } catch (error) {
      this.structuredLogger.error(
        createLogEntry('clan_create', 'error', actorId, {
          correlationId,
          resource: 'clan',
          details: { name: dto.name },
          error: error instanceof Error ? error.message : String(error),
        }) as any,
      );
      throw error;
    }
  }

  /** POST /social/clans/:id/join  — Join a clan */
  @Post(':id/join')
  @ApiOperation({ summary: 'Join a public clan' })
  async joinClan(@Req() req: Request, @Param('id') id: string) {
    const actorId = this.resolveActorId(req);
    const correlationId = (req.headers['x-correlation-id'] as string) || this.generateCorrelationId();

    try {
      this.structuredLogger.log(
        createLogEntry('clan_join', 'initiated', actorId, {
          correlationId,
          resource: 'clan',
          resourceId: id,
        }),
      );

      const result = await this.clansService.joinClan(id, actorId);

      this.structuredLogger.log(
        createLogEntry('clan_join', 'completed', actorId, {
          correlationId,
          resource: 'clan',
          resourceId: id,
        }),
      );

      return result;
    } catch (error) {
      this.structuredLogger.error(
        createLogEntry('clan_join', 'error', actorId, {
          correlationId,
          resource: 'clan',
          resourceId: id,
          error: error instanceof Error ? error.message : String(error),
        }) as any,
      );
      throw error;
    }
  }

  /** POST /social/clans/:id/leave  — Leave a clan */
  @Post(':id/leave')
  @ApiOperation({ summary: 'Leave a clan' })
  async leaveClan(@Req() req: Request, @Param('id') id: string) {
    const actorId = this.resolveActorId(req);
    return this.clansService.leaveClan(id, actorId);
  }

  /** PATCH /social/clans/:id  — Update clan (owner only) */
  @Patch(':id')
  @ApiOperation({ summary: 'Update clan info (owner only)' })
  async updateClan(@Req() req: Request, @Param('id') id: string, @Body() dto: UpdateClanDto) {
    const actorId = this.resolveActorId(req);
    return this.clansService.updateClan(id, actorId, dto);
  }

  /** DELETE /social/clans/:id  — Disband clan (owner only) */
  @Delete(':id')
  @ApiOperation({ summary: 'Disband a clan (owner only)' })
  async disbandClan(@Req() req: Request, @Param('id') id: string) {
    const actorId = this.resolveActorId(req);
    return this.clansService.disbandClan(id, actorId);
  }
}
