import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { OrgMember } from './org-member.entity';
import { OrgMembersService } from './org-members.service';

@Module({
  imports: [TypeOrmModule.forFeature([OrgMember])],
  providers: [OrgMembersService],
  exports: [OrgMembersService],
})
export class OrgMembersModule {}
