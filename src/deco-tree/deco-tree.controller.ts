import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { UserGuard, type UserRequest } from '../auth/user.guard';
import { DecoTreeService } from './deco-tree.service';
import {
  MESSAGE_MAX,
  ORNAMENT_KINDS,
  type NewOrnament,
  type OrnamentKind,
} from './deco-tree.types';

@Controller('deco-tree')
@UseGuards(UserGuard)
export class DecoTreeController {
  constructor(private readonly decoTree: DecoTreeService) {}

  @Get('people')
  people(@Req() req: UserRequest) {
    return this.decoTree.people(req.portalUser.sub);
  }

  @Get('trees/:ownerId')
  tree(@Req() req: UserRequest, @Param('ownerId') ownerId: string) {
    return this.decoTree.tree(req.portalUser.sub, ownerId);
  }

  @Post('trees/:ownerId/ornaments')
  hang(
    @Req() req: UserRequest,
    @Param('ownerId') ownerId: string,
    @Body() body: Partial<NewOrnament>,
  ) {
    return this.decoTree.hang(req.portalUser, ownerId, parseNewOrnament(body));
  }
}

function parseNewOrnament(body: Partial<NewOrnament>): NewOrnament {
  const message = typeof body?.message === 'string' ? body.message.trim() : '';
  if (!message || message.length > MESSAGE_MAX) {
    throw new BadRequestException(`Захиа 1–${MESSAGE_MAX} тэмдэгт байна`);
  }
  if (!ORNAMENT_KINDS.includes(body.kind as OrnamentKind)) {
    throw new BadRequestException('Чимэглэлээ сонгоно уу');
  }
  return {
    kind: body.kind as OrnamentKind,
    message,
    anonymous: body.anonymous === true,
  };
}
