import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiQuery, ApiTags } from '@nestjs/swagger';
import { APP } from '@rahataid/sdk';
import { ListUserDto } from '@rumsan/extensions/dtos';
import {
    AbilitiesGuard,
    ACTIONS,
    CheckAbilities,
    CurrentUserInterface,
    JwtGuard,
    SUBJECTS,
} from '@rumsan/user';
import { CurrentUser } from '@rumsan/user/lib/auths/decorator/current-user.decorator';
import { UsersService } from './users.service';

@Controller('users')
@ApiTags('Users')
@ApiBearerAuth(APP.JWT_BEARER)
@UseGuards(JwtGuard, AbilitiesGuard)
export class CustomUsersController {
    constructor(private usersService: UsersService) { }

    @Get('wallets')
    @CheckAbilities({ actions: ACTIONS.READ, subject: SUBJECTS.USER })
    getWallets(@Query() dto: ListUserDto) {
        return this.usersService.getWallets(dto);
    }

    // Any logged-in user; always the caller's own rules (from the token), so
    // no 'read user' permission is needed.
    @Get('me/abilities')
    @CheckAbilities({ actions: ACTIONS.READ, subject: SUBJECTS.PUBLIC })
    @ApiQuery({ name: 'projectId', required: false })
    getMyAbilities(
        @CurrentUser() user: CurrentUserInterface,
        @Query('projectId') projectId?: string
    ) {
        return this.usersService.getMyAbilities(Number(user.id), projectId);
    }

    @Get('stats')
    @CheckAbilities({ actions: ACTIONS.READ, subject: SUBJECTS.USER })
    getUserStats(@Query() dto: ListUserDto) {
        return this.usersService.getUserStats(dto);
    }
}