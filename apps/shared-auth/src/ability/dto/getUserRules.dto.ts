import { IsNumber, IsOptional, IsString } from 'class-validator';

export class GetUserRulesDTO {
  @IsNumber()
  userId: number;

  // Without projectId: global roles only. With it: global + that project's roles.
  @IsOptional()
  @IsString()
  projectId?: string;
}
