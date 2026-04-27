import {
    BadRequestException,
    Body,
    Controller,
    Get,
  Headers,
    Logger,
    Param,
    Patch,
    Post,
    Query,
    Req,
    UnauthorizedException,
} from '@nestjs/common';
import { Request } from 'express';
import { resolveActorIdFromRequest } from '../common/auth-context.util';
import { TransactionsService } from './transactions.service';

const UUID_V4_OR_V7_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

@Controller('transactions')
export class TransactionsController {
  private readonly logger = new Logger(TransactionsController.name);

  constructor(private readonly transactionsService: TransactionsService) {}

  private resolveActorId(req: Request): string {
    return resolveActorIdFromRequest(req, this.logger, 'transactions');
  }

  private assertValidSystemKey(systemKey?: string): void {
    const expectedSystemKey = String(process.env.SYSTEM_API_KEY || '').trim();
    if (!expectedSystemKey) {
      throw new UnauthorizedException('SYSTEM_API_KEY not configured');
    }

    if (!systemKey || systemKey !== expectedSystemKey) {
      throw new UnauthorizedException('Invalid system key');
    }
  }

  @Get('admin/all')
  async getAllTransactions(
    @Headers('x-system-key') systemKey?: string,
    @Query('status') status?: 'PENDING_CONFIRMATION' | 'DISPUTED' | 'COMPLETED' | 'CANCELLED',
  ) {
    this.assertValidSystemKey(systemKey);
    return {
      data: await this.transactionsService.getAllTransactions(status),
    };
  }

  @Get('admin/disputes')
  async getAllDisputes(
    @Headers('x-system-key') systemKey?: string,
    @Query('status') status?: 'OPEN' | 'RESOLVED' | 'REJECTED' | 'CANCELLED',
  ) {
    this.assertValidSystemKey(systemKey);
    return {
      data: await this.transactionsService.getAllDisputes(status),
    };
  }

  @Get('my')
  async getMyTransactions(
    @Req() req: Request,
    @Query('status') status?: 'PENDING_CONFIRMATION' | 'DISPUTED' | 'COMPLETED' | 'CANCELLED',
  ) {
    const actorId = this.resolveActorId(req);
    this.logger.log(`[transactions] 📥 /my GET - actorId=${actorId}`);

    return {
      data: await this.transactionsService.getMyTransactions(actorId, status),
    };
  }

  @Get('transfers/my')
  async getMyTransfers(
    @Req() req: Request,
    @Query('status') status?: 'PENDING_CONFIRMATION' | 'DISPUTED' | 'COMPLETED' | 'CANCELLED',
  ) {
    const actorId = this.resolveActorId(req);
    this.logger.log(`[transactions] 📥 /transfers/my GET - actorId=${actorId}`);

    return {
      data: await this.transactionsService.getMyTransfers(actorId, status),
    };
  }

  @Get('disputes/my')
  async getMyDisputes(
    @Req() req: Request,
    @Query('status') status?: 'OPEN' | 'RESOLVED' | 'REJECTED' | 'CANCELLED',
  ) {
    const actorId = this.resolveActorId(req);
    this.logger.log(`[transactions] 📥 /disputes/my GET - actorId=${actorId}`);

    return {
      data: await this.transactionsService.getMyDisputes(actorId, status),
    };
  }

  @Get(':id')
  async getById(@Param('id') id: string, @Req() req: Request) {
    const actorId = this.resolveActorId(req);
    this.logger.log(`[transactions] 📥 /:id GET - transactionId=${id}, actorId=${actorId}`);

    return this.transactionsService.getTransactionById(id, actorId);
  }

  @Get(':id/guide')
  async getGuide(@Param('id') id: string, @Req() req: Request) {
    const actorId = this.resolveActorId(req);
    return this.transactionsService.getTransactionGuide(id, actorId);
  }

  @Post(':id/guide/answer')
  async answerGuide(
    @Param('id') id: string,
    @Req() req: Request,
    @Body() body: {
      stepKey: 'DELIVERY_MODE' | 'MEETING_ZONE' | 'MEETING_PLACE' | 'MEETING_DATE' | 'MEETING_TIME' | 'DAY_STATUS' | 'DELIVERY_CONFIRMATION';
      value: string;
      payload?: Record<string, unknown>;
    },
  ) {
    const actorId = this.resolveActorId(req);
    if (!body?.stepKey || !body?.value) {
      throw new BadRequestException('stepKey and value are required');
    }
    return this.transactionsService.answerTransactionGuide(id, actorId, body);
  }

  @Get('guide/meeting-places/list')
  async listMeetingPlaces(
    @Query('city') city?: string,
    @Query('zone') zone?: string,
  ) {
    return {
      data: await this.transactionsService.listMeetingPlaces(city, zone),
    };
  }

  @Patch(':id/transfers/:transferId/confirm')
  async confirmTransfer(
    @Param('id') id: string,
    @Param('transferId') transferId: string,
    @Req() req: Request,
  ) {
    const actorId = this.resolveActorId(req);
    this.logger.log(`[transactions] 📥 /:id/transfers/:transferId/confirm PATCH - transactionId=${id}, transferId=${transferId}, actorId=${actorId}`);

    return this.transactionsService.confirmTransfer(id, transferId, actorId);
  }

  @Patch(':id/confirm')
  async confirmTransaction(
    @Param('id') id: string,
    @Req() req: Request,
  ) {
    const actorId = this.resolveActorId(req);
    this.logger.log(`[transactions] 📥 /:id/confirm PATCH - transactionId=${id}, actorId=${actorId}`);

    return this.transactionsService.confirmTransaction(id, actorId);
  }

  @Post(':id/cancel')
  async cancelTransaction(
    @Param('id') id: string,
    @Req() req: Request,
    @Body() body?: { reason?: string },
  ) {
    const actorId = this.resolveActorId(req);
    this.logger.log(`[transactions] 📥 /:id/cancel POST - transactionId=${id}, actorId=${actorId}`);

    return this.transactionsService.cancelTransaction(id, actorId, body?.reason || 'Cancelled by participant');
  }

  @Post(':id/disputes')
  async openDispute(
    @Param('id') id: string,
    @Req() req: Request,
    @Body() body?: { reason?: string },
  ) {
    const actorId = this.resolveActorId(req);
    if (!body?.reason?.trim()) {
      throw new BadRequestException('reason is required');
    }
    this.logger.log(`[transactions] 📥 /:id/disputes POST - transactionId=${id}, actorId=${actorId}`);

    return this.transactionsService.openDispute(id, actorId, body.reason);
  }

  @Patch('disputes/:id/resolve')
  async resolveDispute(
    @Param('id') id: string,
    @Req() req: Request,
    @Body() body?: { action?: 'RESUME' | 'CANCEL_TRANSACTION' | 'REJECT'; notes?: string },
  ) {
    const actorId = this.resolveActorId(req);
    if (!body?.action) {
      throw new BadRequestException('action is required');
    }
    this.logger.log(`[transactions] 📥 /disputes/:id/resolve PATCH - disputeId=${id}, actorId=${actorId}`);

    return this.transactionsService.resolveDispute(id, actorId, body.action, body.notes);
  }

  @Patch('admin/disputes/:id/resolve')
  async resolveDisputeAsSystem(
    @Param('id') id: string,
    @Headers('x-system-key') systemKey: string,
    @Headers('x-actor-id') actorIdHeader?: string,
    @Body() body?: { action?: 'RESUME' | 'CANCEL_TRANSACTION' | 'REJECT'; notes?: string },
  ) {
    this.assertValidSystemKey(systemKey);
    const actorId = String(actorIdHeader || '').trim();
    if (!UUID_V4_OR_V7_REGEX.test(actorId)) {
      throw new BadRequestException('x-actor-id header must be a valid UUID');
    }
    if (!body?.action) {
      throw new BadRequestException('action is required');
    }

    return this.transactionsService.resolveDisputeAsSystem(id, actorId, body.action, body.notes);
  }
}
