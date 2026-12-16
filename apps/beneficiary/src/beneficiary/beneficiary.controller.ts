// This Source Code Form is subject to the terms of the Mozilla Public License, v. 2.0.
// If a copy of the MPL was not distributed with this file, You can obtain one at http://mozilla.org/MPL/2.0/.
import { Controller, Param } from '@nestjs/common';
import { MessagePattern, Payload } from '@nestjs/microservices';
import {
  AddBeneficiariesToGroupDto,
  AddGroupsPurposeDto,
  CreateBeneficiaryDto,
  CreateBeneficiaryGroupsDto,
  CreateBeneficiaryTransactionDto,
  ImportTempBenefDto,
  ListBeneficiariesByGroupDto,
  ListBeneficiaryDto,
  ListBeneficiaryGroupDto,
  ListTempGroupsDto,
  UpdateBeneficiaryDto,
  UpdateBeneficiaryGroupDto
} from '@rahataid/extensions';
import {
  BeneficiaryJobs
} from '@rahataid/sdk';
import { UUID } from 'crypto';
import { BeneficiaryService } from './beneficiary.service';
import { BeneficiaryUtilsService } from './beneficiary.utils.service';
import { BeneficiaryStatService } from './beneficiaryStat.service';
import { GroupSyncService } from './group-sync.service';
// import { VerificationService } from './verification.service';

@Controller()
export class BeneficiaryController {
  constructor(
    private readonly service: BeneficiaryService,
    private readonly utilService: BeneficiaryUtilsService,
    private readonly statsService: BeneficiaryStatService,
    // private readonly verificationService: VerificationService,
    private readonly groupSyncService: GroupSyncService,
  ) { }


  @MessagePattern({ cmd: BeneficiaryJobs.CREATE })
  async create(@Payload() payload: any) {
    if (payload && payload.multiChainWallets) {
      if (typeof payload.multiChainWallets === 'string') {
        try {
          payload.multiChainWallets = JSON.parse(payload.multiChainWallets);
        } catch (e) {
          console.error('[BENEFICIARY CONTROLLER] Failed to parse multiChainWallets:', e);
          payload.multiChainWallets = [];
        }
      } else if (!Array.isArray(payload.multiChainWallets)) {
        payload.multiChainWallets = [];
      }
    }

    return this.service.create(payload);
  }

  @MessagePattern({ cmd: BeneficiaryJobs.GET })
  async getBeneficiary(uuid: UUID) {
    return this.service.findOne(uuid);
  }

  @MessagePattern({ cmd: BeneficiaryJobs.REFRESH_STATS })
  async refreshStats() {
    return this.service.refreshStats();
  }

  @MessagePattern({ cmd: BeneficiaryJobs.FIND_PHONE_BY_UUID })
  async findPhoneByUUID(uuid: UUID[]) {
    return this.service.findPhoneByUUID(uuid);
  }

  @MessagePattern({ cmd: BeneficiaryJobs.GET_BY_WALLET })
  async getBeneficiaryByWallet(wallet: string) {
    return this.service.findOneByWallet(wallet);
  }

  @MessagePattern({ cmd: BeneficiaryJobs.GET_BULK_BY_WALLET })
  async getBulkBeneficiaryByWallet(payload: { walletAddresses: string[]; chainType?: string }) {
    return this.service.findBulkByWallet(payload.walletAddresses, payload.chainType);
  }

  @MessagePattern({ cmd: BeneficiaryJobs.GET_BY_PHONE })
  async getBeneficiaryByPhone(payload: { phone: string, projectUUID: string }) {
    return this.service.findOneByPhone(payload);
  }

  @MessagePattern({ cmd: BeneficiaryJobs.CREATE_BULK })
  async createBulk(@Payload() data) {
    // const payloadData = Array.isArray(data?.data) ? data?.data : data?.payload;

    return await this.service.createBulkBeneficiaries(
      data?.payload,
      data?.projectUUID,
      data?.data?.walkinBulk
    );

  }

  @MessagePattern({ cmd: BeneficiaryJobs.CREATE_BULK_WITH_GROUP })
  async createBulkWithGroup(@Payload() data) {
    return this.service.createBulkWithGroup(
      data?.payload,
      data?.projectUUID,
      data?.groupName,
      data?.groupPurpose
    );
  }

  @MessagePattern({
    cmd: BeneficiaryJobs.IMPORT_BENEFICIARY_LARGE_QUEUE,
  })
  createBulkWithQueue(@Payload() queueData) {
    const payloadData = Array.isArray(queueData?.data)
      ? queueData?.data
      : queueData?.payload;
    return this.service.createBulkWithQueue(payloadData, queueData);
  }

  @MessagePattern({ cmd: BeneficiaryJobs.LIST })
  async list(dto: ListBeneficiaryDto) {
    return this.service.list(dto);
  }

  @MessagePattern({ cmd: BeneficiaryJobs.LEAD_CONVERSION_BENEFICIARY })
  async leadConversions(dto: ListBeneficiaryDto) {
    return this.service.listBeneficiaryPiiByWalletAddress(dto);
  }

  @MessagePattern({ cmd: BeneficiaryJobs.LIST_BY_PROJECT })
  async listByProject(data: any) {
    return this.service.listBenefByProject(data);
  }


  @MessagePattern({ cmd: BeneficiaryJobs.GET_ONE_BENEFICIARY })
  async findOneBeneficiary(data: any) {
    return this.service.findOneBeneficiary(data);
  }

  @MessagePattern({ cmd: BeneficiaryJobs.GET_BENEFICIARY_DETAILS_BY_PHONE })
  async getBeneficiaryByPhoneOnly(payload: { phone: string }) {
    return this.service.getBeneficiaryByPhoneOnly(payload);
  }

  @MessagePattern({ cmd: BeneficiaryJobs.LIST_PII })
  async listPiiData(dto: any) {
    return this.service.listPiiData(dto);
  }

  @MessagePattern({ cmd: BeneficiaryJobs.STATS })
  async stats() {
    return this.statsService.getAllStats();
  }

  @MessagePattern({ cmd: BeneficiaryJobs.PROJECT_STATS })
  async projectStats(uuid: string) {
    return this.statsService.getAllStats(uuid);
  }

  // @MessagePattern({ cmd: BeneficiaryJobs.ADD_TO_PROJECT })
  // async addToProject(payload: any) {
  //   const { dto, projectUid } = payload;
  //   return this.service.addBeneficiaryToProject(dto, projectUid);
  // }

  // @MessagePattern({ cmd: BeneficiaryJobs.BULK_ADD_TO_PROJECT })
  // async bulkaddToProject(payload: addBulkBeneficiaryToProject) {
  //   return this.service.addBulkBeneficiaryToProject(payload);
  // }
  //
  @MessagePattern({ cmd: BeneficiaryJobs.ASSIGN_TO_PROJECT })
  async assignToProject(payload: any) {
    return this.utilService.assignBeneficiaryToProject(payload);
  }

  // @MessagePattern({ cmd: BeneficiaryJobs.BULK_ASSIGN_TO_PROJECT })
  // async bulkAssignToProject(payload: any) {
  //   return this.service.bulkAssignToProject(payload);
  // }

  @MessagePattern({ cmd: BeneficiaryJobs.UPDATE })
  update(@Param('uuid') uuid: UUID, @Payload() dto: UpdateBeneficiaryDto) {
    const benefUUID = uuid ? uuid : dto.uuid;
    return this.service.update(benefUUID, dto);
  }

  @MessagePattern({ cmd: BeneficiaryJobs.DELETE })
  delete(payload: any) {
    return this.service.delete(payload.uuid);
  }

  @MessagePattern({ cmd: BeneficiaryJobs.REMOVE })
  async remove(payload: any) {
    return this.service.remove(payload);
  }

  // @MessagePattern({ cmd: BeneficiaryJobs.GENERATE_LINK })
  // generateLink(uuid: UUID) {
  //   return this.verificationService.generateLink(uuid);
  // }

  // @MessagePattern({ cmd: BeneficiaryJobs.VALIDATE_WALLET })
  // validateWallet(validationData: ValidateWallet) {
  //   return this.verificationService.validateWallet(validationData);
  // }

  // @MessagePattern({ cmd: BeneficiaryJobs.VERIFY_SIGNATURE })
  // verifySignature(verificationData: any) {
  //   return this.verificationService.verifySignature(verificationData);
  // }

  // @MessagePattern({ cmd: BeneficiaryJobs.LIST_REFERRAL })
  // listVendorReferral(data) {
  //   return this.service.listReferredBen(data);
  // }

  @MessagePattern({ cmd: BeneficiaryJobs.LIST_BEN_VENDOR_COUNT })
  getTotalCount(data) {
    return this.service.getTotalCount(data);
  }

  @MessagePattern({ cmd: BeneficiaryJobs.GET_PROJECT_SPECIFIC })
  getProjectSpecific(data) {
    return this.service.getProjectSpecificData(data);
  }

  @MessagePattern({ cmd: BeneficiaryJobs.GET_TABLE_STATS })
  getTableStats() {
    return this.statsService.getTableStats();
  }

  @MessagePattern({ cmd: BeneficiaryJobs.ADD_GROUP })
  addGroup(payload: CreateBeneficiaryGroupsDto) {
    return this.service.addGroup(payload);
  }

  // used by AA inkind walk-in redemption
  @MessagePattern({ cmd: BeneficiaryJobs.ADD_BENEFICIARIES_TO_GROUP })
  addBeneficiariesToGroup(payload: AddBeneficiariesToGroupDto) {
    return this.service.addBeneficiariesToGroup(payload);
  }

  @MessagePattern({ cmd: BeneficiaryJobs.UPLOAD_BENEFICIARIES_TO_GROUP })
  uploadBeneficiariesToGroup(
    @Payload() payload: { dtos: CreateBeneficiaryDto[]; groupUuid: string },
  ) {
    return this.service.uploadBeneficiariesToGroup(payload.dtos, payload.groupUuid);
  }

  @MessagePattern({ cmd: BeneficiaryJobs.GET_ONE_GROUP })
  getGroup(payload: string | ({ uuid: string } & ListBeneficiariesByGroupDto)) {
    if (typeof payload === 'string') {
      return this.service.getOneGroup(payload);
    }
    const { uuid, ...dto } = payload;
    return this.service.getOneGroup(uuid, dto);
  }

  // Handles the event for exporting a group beneficiary bank account fails.
  @MessagePattern({ cmd: BeneficiaryJobs.GET_GROUP_BENEF_FAIL_ACCOUNT })
  exportGroupBeneficiaryAccountFailed(uuid: string) {
    return this.service.getGroupBeneficiariesFailedAccount(uuid)
  }

  @MessagePattern({ cmd: BeneficiaryJobs.REMOVE_ONE_GROUP })
  removeGroup(uuid: string) {
    return this.service.removeOneGroup(uuid);
  }

  @MessagePattern({ cmd: BeneficiaryJobs.DELETE_ONE_GROUP })
  deleteGroup(uuid: string) {
    return this.service.deleteOneGroup(uuid);
  }

  @MessagePattern({ cmd: BeneficiaryJobs.GROUP_ACCOUNT_CHECK })
  groupAttributesCheck(uuid: string) {
    return this.service.groupAttributesCheck(uuid);
  }

  @MessagePattern({ cmd: BeneficiaryJobs.GROUP_FORCE_INVALIDATE })
  groupForceInvalidate(uuid: string) {
    return this.service.groupForceInvalidate(uuid);
  }

  @MessagePattern({ cmd: BeneficiaryJobs.GET_GROUP_BANK_CHECK_STATUS })
  getGroupBankCheckStatus(uuid: string) {
    return this.service.getGroupBankCheckStatus(uuid);
  }

  @MessagePattern({ cmd: BeneficiaryJobs.GET_BENEFICIARY_BANK_ACCOUNT })
  getBeneficiaryBankAccount(payload: { uuid?: string; walletAddress?: string }) {
    return this.service.getBeneficiaryBankAccount(payload);
  }

  @MessagePattern({ cmd: BeneficiaryJobs.GET_ALL_GROUPS })
  getAllGroups(dto: ListBeneficiaryGroupDto) {
    return this.service.getAllGroups(dto);
  }

  @MessagePattern({ cmd: BeneficiaryJobs.UPDATE_GROUP })
  updateGroup(
    @Param('uuid') uuid: UUID,
    @Payload() dto: UpdateBeneficiaryGroupDto
  ) {
    const groupUUID = uuid ? uuid : dto?.uuid;
    return this.service.updateGroup(groupUUID, dto);
  }

  @MessagePattern({ cmd: BeneficiaryJobs.ADD_GROUP_PURPOSE })
  addGroupPurpose(
    @Payload() dto: AddGroupsPurposeDto
  ) {
    return this.service.addGroupPurpose(dto);
  }

  // Reported by the project service when a group import finishes or finally fails
  @MessagePattern({ cmd: BeneficiaryJobs.GROUP_ASSIGN_SYNC_RESULT })
  groupAssignSyncResult(payload: {
    projectId: string;
    beneficiaryGroupId: string;
    status: 'SUCCESS' | 'FAILED';
    error?: string;
  }) {
    return this.service.handleGroupAssignSyncResult(payload);
  }

  @MessagePattern({ cmd: BeneficiaryJobs.ASSIGN_GROUP_TO_PROJECT })
  async assignGroupToProject(payload: any) {
    return this.service.assignBeneficiaryGroupToProject(payload);
  }

  @MessagePattern({ cmd: BeneficiaryJobs.LIST_GROUP_BY_PROJECT })
  async listGroupByProject(data: any) {
    return this.service.listBenefGroupByProject(data);
  }

  @MessagePattern({ cmd: BeneficiaryJobs.GET_ONE_GROUP_BY_PROJECT })
  async getOneGroupByProject(uuid: UUID) {
    return this.service.getOneGroupByProject(uuid);
  }
  @MessagePattern({ cmd: BeneficiaryJobs.LIST_GROUP_BY_UUID })
  async listGroupByUuid(uuid: UUID[]) {
    return this.service.listGroupByUUid(uuid);
  }

  @MessagePattern({
    cmd: BeneficiaryJobs.IMPORT_BENEFICIARIES_FROM_COMMUNITY_TOOL,
  })
  async importBeneficiariesFromTool(data: any) {
    return this.service.importBeneficiariesFromTool(data);
  }

  @MessagePattern({ cmd: BeneficiaryJobs.LIST_TEMP_BENEFICIARY })
  async listTempBeneficiaries(data: any) {
    return this.service.listTempBeneficiaries(data.uuid, data.query);
  }

  @MessagePattern({ cmd: BeneficiaryJobs.LIST_TEMP_GROUPS })
  async listTempGroups(query: ListTempGroupsDto) {
    return this.service.listTempGroups(query);
  }

  @MessagePattern({ cmd: BeneficiaryJobs.IMPORT_TEMP_BENEFICIARIES })
  async importTempBeneficiary(data: ImportTempBenefDto) {
    return this.service.importTempBeneficiaries(data);
  }

  @MessagePattern({ cmd: BeneficiaryJobs.GET_STATS })
  async getProjectStats(data: any) {
    return this.service.projectStatsDataSource(data.uuid);
  }

  @MessagePattern({ cmd: BeneficiaryJobs.GET_ALL_STATS })
  async getAllStats() {
    return this.service.allDataSource();
  }

  @MessagePattern({ cmd: BeneficiaryJobs.CALCULATE_STATS })
  async syncProjectStats(payload) {
    return this.service.syncProjectStats(payload.projectUUID)
  }

  @MessagePattern({ cmd: BeneficiaryJobs.DELETE_BENEFICIARY_AND_PII })
  async deleteBenefAndPii(payload: any) {
    return this.service.deleteBenefAndPii(payload);
  }

  @MessagePattern({ cmd: BeneficiaryJobs.GET_BEN_REPORTING_LOGS })
  async getBenReportingLogs(payload: any) {
    return this.service.getBenReportingLogs(payload);
  }

  @MessagePattern({ cmd: BeneficiaryJobs.GET_BENEF_DETAILS_BY_PROJECT })
  async getBenefDetailsByProject(data: any) {
    return this.service.getBenefDetailsByProject(data);
  }

  @MessagePattern({ cmd: BeneficiaryJobs.GET_GROUP_DETAILS_BY_UUIDS })
  async getGroupDetailsByUuids(uuids: UUID[]) {
    return this.service.getGroupDetailsByUuids(uuids);
  }

  @MessagePattern({ cmd: BeneficiaryJobs.CREATE_BENEFICIARY_WITH_DB_TRANSACTION })
  async createBeneficiaryWithDbTransaction(data: CreateBeneficiaryTransactionDto) {
    return this.service.createBeneficiaryWithDbTransaction(data);
  }

  @MessagePattern({ cmd: BeneficiaryJobs.SYNC_GROUP_TO_PROJECTS })
  async syncGroup(@Payload() payload: { groupUuid: string }) {
    return this.groupSyncService.syncGroup(payload.groupUuid);
  }
}
