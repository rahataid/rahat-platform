// This Source Code Form is subject to the terms of the Mozilla Public License, v. 2.0.
// If a copy of the MPL was not distributed with this file, You can obtain one at http://mozilla.org/MPL/2.0/.
import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards
} from '@nestjs/common';
import { MessagePattern, Payload } from '@nestjs/microservices';
import { ApiBearerAuth, ApiParam, ApiTags } from '@nestjs/swagger';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import {
  GetVendorOtp,
  VendorAddToProjectDto,
  VendorPasswordRegisterDto,
  VendorRegisterDto,
  VendorUpdateDto,
  VerifyVendorOtp
} from '@rahataid/extensions';
import { ACTIONS, APP, SUBJECTS, VendorJobs } from '@rahataid/sdk';
import { Request } from '@rumsan/sdk/types';

import { RequestDetails } from '@rumsan/extensions/decorators';
import { ChangePasswordDto, PasswordLoginDto } from '@rumsan/extensions/dtos';
import {
  CheckAbilities,
  CurrentUserInterface,
  JwtGuard,
  ONE_MINUTE_MS,
  ThrottleTarget,
} from '@rumsan/user';
import { CurrentUser } from '@rumsan/user/lib/auths/decorator/current-user.decorator';
import { UUID } from 'crypto';
import { Address } from 'viem';
import { DbAbilitiesGuard } from '../decorators/db-abilities.guard';
import { GetVendorsDTO } from './dto/get-vendors.dto';
import { VendorsService } from './vendors.service';


@ApiTags('Vendors')
@Controller('vendors')
export class VendorsController {
  constructor(private readonly vendorService: VendorsService) { }


  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 5, ttl: ONE_MINUTE_MS } })
  @ThrottleTarget('wallet', 3, 60 * ONE_MINUTE_MS)
  @Post('')
  registerVendor(@Body() dto: VendorRegisterDto) {
    return this.vendorService.registerVendor(dto);
  }

  @ApiBearerAuth(APP.JWT_BEARER)
  @UseGuards(JwtGuard, DbAbilitiesGuard)
  @CheckAbilities({ actions: ACTIONS.READ, subject: SUBJECTS.VENDOR_PLATFORM })
  @Get('')
  listVendor(@Query() dto: GetVendorsDTO) {
    return this.vendorService.listVendor(dto);
  }

  @MessagePattern({ cmd: VendorJobs.LIST_BY_PROJECT })
  listByProject(dto) {
    return this.vendorService.listProjectVendor(dto);
  }

  @ApiBearerAuth(APP.JWT_BEARER)
  @UseGuards(JwtGuard, DbAbilitiesGuard)
  @CheckAbilities({ actions: ACTIONS.READ, subject: SUBJECTS.VENDOR_PLATFORM })
  @Get('/stats')
  getVendorCount() {
    return this.vendorService.getVendorCount();
  }

  // @ApiBearerAuth(APP.JWT_BEARER)
  // @UseGuards(JwtGuard, DbAbilitiesGuard)
  // @CheckAbilities({ actions: ACTIONS.READ, subject: SUBJECTS.VENDOR_PLATFORM })
  @ApiParam({ name: 'id', required: true })
  @Get('/:id')
  getVendor(@Param('id') id: UUID | Address,
  ) {
    return this.vendorService.getVendor(id,);
  }

  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 5, ttl: ONE_MINUTE_MS } })
  @ThrottleTarget('address', 3, 15 * ONE_MINUTE_MS)
  @Post('/getOtp')
  getOtp(@Body() dto: GetVendorOtp, @RequestDetails() rdetails: any) {
    return this.vendorService.getOtp(dto, rdetails);
  }

  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 10, ttl: ONE_MINUTE_MS } })
  @ThrottleTarget('address', 5, 15 * ONE_MINUTE_MS)
  @Post('/verifyOtp')
  verifyOtp(@Body() dto: VerifyVendorOtp, @RequestDetails() rdetails: any) {
    return this.vendorService.verifyOtp(dto, rdetails);
  }

  @ApiBearerAuth(APP.JWT_BEARER)
  // @UseGuards(JwtGuard, DbAbilitiesGuard)
  // @CheckAbilities({ actions: ACTIONS.UPDATE, subject: SUBJECTS.VENDOR_PLATFORM })
  @ApiParam({ name: 'uuid', required: true })
  @Patch('/update/:uuid')
  updateVendor(@Param('uuid') uuid: UUID, @Body() dto: VendorUpdateDto) {
    return this.vendorService.updateVendor(dto, uuid);
  }

  @ApiBearerAuth(APP.JWT_BEARER)
  @UseGuards(JwtGuard, DbAbilitiesGuard)
  @CheckAbilities({ actions: ACTIONS.DELETE, subject: SUBJECTS.VENDOR_PLATFORM })
  @Patch('remove/:vendorId')
  @ApiParam({ name: 'vendorId', required: true })
  async removeVendor(
    @Param('vendorId') vendorId: UUID,
    @Body('projectId') projectId?: UUID
  ) {
    return this.vendorService.removeVendor(vendorId, projectId);
  }

  @ApiBearerAuth(APP.JWT_BEARER)
  @UseGuards(JwtGuard, DbAbilitiesGuard)
  @CheckAbilities({ actions: ACTIONS.CREATE, subject: SUBJECTS.VENDOR })
  @Post('/bulk-assign')
  bulkAssign(
    @Body() data: {
      vendorIds: string[];
      projectIds: string[];
    }
  ) {
    console.log('bulkAssign called with data:', data); // Debugging log
    return this.vendorService.bulkAssignToProject(data);
  }

  ///microservice
  @MessagePattern({ cmd: VendorJobs.GET_REDEMPTION_VENDORS })
  listRedemptionVendors(data) {
    return this.vendorService.listRedemptionVendor(data);
  }

  @MessagePattern({ cmd: VendorJobs.ASSIGN_PROJECT })
  assignToProject(@Payload() dto: VendorAddToProjectDto) {
    return this.vendorService.assignToProject(dto);
  }
  // @MessagePattern({ cmd: VendorJobs.BULK_ASSIGN_TO_PROJECTS })
  // bulkAssignToProject(@Payload() dto: BulkVendorAssignToProjectDto) {
  //   return this.vendorService.bulkAssignToProject(dto);
  // }
  @MessagePattern({ cmd: VendorJobs.GET_VENDOR_STATS })
  getVendorStats(@Payload() dto: any) {
    return this.vendorService.getVendorClaimStats(dto);
  }

  @MessagePattern({ cmd: VendorJobs.GET_BY_UUID })
  getVenderByUuid(@Payload() dto: any) {
    return this.vendorService.getVendorByUuid(dto);
  }

  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 5, ttl: ONE_MINUTE_MS } })
  @ThrottleTarget('username', 3, 60 * ONE_MINUTE_MS)
  @Post('password-register')
  passwordRegister(
    @Body() dto: VendorPasswordRegisterDto,
    @RequestDetails() rdetails: Request
  ) {
    return this.vendorService.registerVendorWithPassword(dto, rdetails);
  }

  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 10, ttl: ONE_MINUTE_MS } })
  @ThrottleTarget('identifier', 5, 15 * ONE_MINUTE_MS)
  @Post('password-login')
  passwordLogin(
    @Body() dto: PasswordLoginDto,
    @RequestDetails() rdetails: Request
  ) {
    return this.vendorService.loginByPassword(dto, rdetails);
  }

  @ApiBearerAuth(APP.JWT_BEARER)
  @UseGuards(JwtGuard)
  @Post('password-change')
  passwordChange(
    @CurrentUser() user: CurrentUserInterface,
    @Body() dto: ChangePasswordDto
  ) {
    return this.vendorService.changeVendorPassword(user, dto);
  }
}
