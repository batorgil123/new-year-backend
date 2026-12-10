import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AuthModule } from '../auth/auth.module';
import { UserEntity, UserSchema } from '../db/schemas';
import { DecoTreeController } from './deco-tree.controller';
import { OrnamentEntity, OrnamentSchema } from './deco-tree.schema';
import { DecoTreeService } from './deco-tree.service';

@Module({
  imports: [
    AuthModule,
    MongooseModule.forFeature([
      { name: UserEntity.name, schema: UserSchema },
      { name: OrnamentEntity.name, schema: OrnamentSchema },
    ]),
  ],
  controllers: [DecoTreeController],
  providers: [DecoTreeService],
})
export class DecoTreeModule {}
