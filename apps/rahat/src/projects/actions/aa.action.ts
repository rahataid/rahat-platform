// This Source Code Form is subject to the terms of the Mozilla Public License, v. 2.0.
// If a copy of the MPL was not distributed with this file, You can obtain one at http://mozilla.org/MPL/2.0/.
import { AAJobs, MS_ACTIONS } from '@rahataid/sdk';
import { ProjectActionFunc } from '@rahataid/sdk/project/project.types';

export const aaActions: ProjectActionFunc = {
  /***********************
   * Development Only
   *************************/
  [MS_ACTIONS.AAPROJECT.TRIGGERS.DEV_ONLY]: (uuid, payload, sendCommand) =>
    sendCommand({ cmd: AAJobs.TRIGGERS.DEV_ONLY, uuid }, payload),
  /************************/

  // **** triggers start ******//
  [MS_ACTIONS.AAPROJECT.TRIGGERS.ADD]: (uuid, payload, sendCommand) =>
    sendCommand({ cmd: AAJobs.TRIGGERS.ADD, uuid }, payload),

  [MS_ACTIONS.AAPROJECT.TRIGGERS.REMOVE]: (uuid, payload, sendCommand) =>
    sendCommand({ cmd: AAJobs.TRIGGERS.REMOVE, uuid }, payload),

  [MS_ACTIONS.AAPROJECT.TRIGGERS.GET_ALL]: (uuid, payload, sendCommand) =>
    sendCommand({ cmd: AAJobs.TRIGGERS.GET_ALL, uuid }, payload),

  [MS_ACTIONS.AAPROJECT.TRIGGERS.GET_ONE]: (uuid, payload, sendCommand) =>
    sendCommand({ cmd: AAJobs.TRIGGERS.GET_ONE, uuid }, payload),

  [MS_ACTIONS.AAPROJECT.TRIGGERS.ACTIVATE]: (uuid, payload, sendCommand) =>
    sendCommand({ cmd: AAJobs.TRIGGERS.ACTIVATE, uuid }, payload),
  // **** triggers end ******//

  // **** river stations start ******//
  [MS_ACTIONS.AAPROJECT.RIVER_STATIONS.GET_DHM]: (uuid, payload, sendCommand) =>
    sendCommand({ cmd: AAJobs.RIVER_STATIONS.GET_DHM, uuid }, payload),

  [MS_ACTIONS.AAPROJECT.WATER_LEVELS.GET_DHM]: (uuid, payload, sendCommand) =>
    sendCommand({ cmd: AAJobs.WATER_LEVELS.GET_DHM, uuid }, payload),

  [MS_ACTIONS.AAPROJECT.WATER_LEVELS.GET_GLOFAS]: (
    uuid,
    payload,
    sendCommand
  ) => sendCommand({ cmd: AAJobs.WATER_LEVELS.GET_GLOFAS, uuid }, payload),
  // **** river stations end ******//

  // **** activities start ******//
  [MS_ACTIONS.AAPROJECT.ACTIVITIES.COMMUNICATION.SESSION_LOGS]: (
    uuid,
    payload,
    sendCommand
  ) =>
    sendCommand(
      { cmd: AAJobs.ACTIVITIES.COMMUNICATION.SESSION_LOGS, uuid },
      payload
    ),

  [MS_ACTIONS.AAPROJECT.ACTIVITIES.COMMUNICATION.RETRY_FAILED]: (
    uuid,
    payload,
    sendCommand
  ) =>
    sendCommand(
      { cmd: AAJobs.ACTIVITIES.COMMUNICATION.RETRY_FAILED, uuid },
      payload
    ),

  [MS_ACTIONS.AAPROJECT.ACTIVITIES.COMMUNICATION.TRIGGER]: (
    uuid,
    payload,
    sendCommand
  ) =>
    sendCommand(
      { cmd: AAJobs.ACTIVITIES.COMMUNICATION.TRIGGER, uuid },
      payload
    ),

  [MS_ACTIONS.AAPROJECT.ACTIVITIES.ADD]: (uuid, payload, sendCommand) =>
    sendCommand({ cmd: AAJobs.ACTIVITIES.ADD, uuid }, payload),

  [MS_ACTIONS.AAPROJECT.ACTIVITIES.REMOVE]: (uuid, payload, sendCommand) =>
    sendCommand({ cmd: AAJobs.ACTIVITIES.REMOVE, uuid }, payload),

  [MS_ACTIONS.AAPROJECT.ACTIVITIES.GET_ALL]: (uuid, payload, sendCommand) =>
    sendCommand({ cmd: AAJobs.ACTIVITIES.GET_ALL, uuid }, payload),

  [MS_ACTIONS.AAPROJECT.ACTIVITIES.GET_HAVING_COMMS]: (
    uuid,
    payload,
    sendCommand
  ) => sendCommand({ cmd: AAJobs.ACTIVITIES.GET_HAVING_COMMS, uuid }, payload),

  [MS_ACTIONS.AAPROJECT.ACTIVITIES.GET_ONE]: (uuid, payload, sendCommand) =>
    sendCommand({ cmd: AAJobs.ACTIVITIES.GET_ONE, uuid }, payload),

  [MS_ACTIONS.AAPROJECT.ACTIVITIES.UPDATE_STATUS]: (
    uuid,
    payload,
    sendCommand
  ) => sendCommand({ cmd: AAJobs.ACTIVITIES.UPDATE_STATUS, uuid }, payload),

  [MS_ACTIONS.AAPROJECT.ACTIVITIES.UPDATE]: (uuid, payload, sendCommand) =>
    sendCommand({ cmd: AAJobs.ACTIVITIES.UPDATE, uuid }, payload),

  [MS_ACTIONS.AAPROJECT.ACTIVITIES.COMMUNICATION.GET_STATS]: (
    uuid,
    payload,
    sendCommand
  ) =>
    sendCommand(
      { cmd: AAJobs.ACTIVITIES.COMMUNICATION.GET_STATS, uuid },
      payload
    ),
  // **** activities end ******//

  // **** activity categories start ******//
  [MS_ACTIONS.AAPROJECT.ACTIVITY_CATEGORIES.GET_ALL]: (
    uuid,
    payload,
    sendCommand
  ) => sendCommand({ cmd: AAJobs.ACTIVITY_CATEGORIES.GET_ALL, uuid }, payload),

  [MS_ACTIONS.AAPROJECT.ACTIVITY_CATEGORIES.ADD]: (
    uuid,
    payload,
    sendCommand
  ) => sendCommand({ cmd: AAJobs.ACTIVITY_CATEGORIES.ADD, uuid }, payload),

  [MS_ACTIONS.AAPROJECT.ACTIVITY_CATEGORIES.REMOVE]: (
    uuid,
    payload,
    sendCommand
  ) => sendCommand({ cmd: AAJobs.ACTIVITY_CATEGORIES.REMOVE, uuid }, payload),

  [MS_ACTIONS.AAPROJECT.HAZARD_TYPES.GET_ALL]: (uuid, payload, sendCommand) =>
    sendCommand({ cmd: AAJobs.HAZARD_TYPES.GET_ALL, uuid }, payload),
  // **** activity categories end ******//

  // **** phases start ******//
  [MS_ACTIONS.AAPROJECT.PHASES.GET_ONE]: (uuid, payload, sendCommand) =>
    sendCommand({ cmd: AAJobs.PHASES.GET_ONE, uuid }, payload),

  [MS_ACTIONS.AAPROJECT.PHASES.GET_ALL]: (uuid, payload, sendCommand) =>
    sendCommand({ cmd: AAJobs.PHASES.GET_ALL, uuid }, payload),

  [MS_ACTIONS.AAPROJECT.PHASES.GET_STATS]: (uuid, payload, sendCommand) =>
    sendCommand({ cmd: AAJobs.PHASES.GET_STATS, uuid }, payload),

  [MS_ACTIONS.AAPROJECT.PHASES.ADD_TRIGGERS]: (uuid, payload, sendCommand) =>
    sendCommand({ cmd: AAJobs.PHASES.ADD_TRIGGERS, uuid }, payload),

  [MS_ACTIONS.AAPROJECT.PHASES.REVERT_PHASE]: (uuid, payload, sendCommand) =>
    sendCommand({ cmd: AAJobs.PHASES.REVERT_PHASE, uuid }, payload),
  // **** phases end ******//

  // **** stakeholders ******//
  [MS_ACTIONS.AAPROJECT.STAKEHOLDERS.ADD]: (uuid, payload, sendCommand) => {
    payload.appId = uuid || payload.appId;
    return sendCommand({ cmd: AAJobs.STAKEHOLDERS.ADD, uuid }, payload);
  },

  [MS_ACTIONS.AAPROJECT.STAKEHOLDERS.VALIDATE_BULK_STAKEHOLDERS]: (
    uuid,
    payload,
    sendCommand
  ) => {
    payload.appId = uuid || payload.appId;
    return sendCommand(
      { cmd: AAJobs.STAKEHOLDERS.VALIDATE_BULK_STAKEHOLDERS, uuid },
      payload
    );
  },

  [MS_ACTIONS.AAPROJECT.STAKEHOLDERS.BULK_ADD]: (
    uuid,
    payload,
    sendCommand
  ) => {
    payload.appId = uuid || payload.appId;
    return sendCommand({ cmd: AAJobs.STAKEHOLDERS.BULK_ADD, uuid }, payload);
  },

  [MS_ACTIONS.AAPROJECT.STAKEHOLDERS.REMOVE]: (uuid, payload, sendCommand) => {
    payload.appId = uuid || payload.appId;
    return sendCommand({ cmd: AAJobs.STAKEHOLDERS.REMOVE, uuid }, payload);
  },

  [MS_ACTIONS.AAPROJECT.STAKEHOLDERS.UPDATE]: (uuid, payload, sendCommand) => {
    payload.appId = uuid || payload.appId;
    return sendCommand({ cmd: AAJobs.STAKEHOLDERS.UPDATE, uuid }, payload);
  },

  [MS_ACTIONS.AAPROJECT.STAKEHOLDERS.GET_ALL]: (uuid, payload, sendCommand) =>
    sendCommand({ cmd: AAJobs.STAKEHOLDERS.GET_ALL, uuid }, payload),

  [MS_ACTIONS.AAPROJECT.STAKEHOLDERS.GET_ONE]: (uuid, payload, sendCommand) =>
    sendCommand({ cmd: AAJobs.STAKEHOLDERS.GET_ONE, uuid }, payload),

  // **** stakeholders end ******//

  // **** Stakeholders groups ******//
  [MS_ACTIONS.AAPROJECT.STAKEHOLDERS.GET_ALL_GROUPS]: (
    uuid,
    payload,
    sendCommand
  ) => sendCommand({ cmd: AAJobs.STAKEHOLDERS.GET_ALL_GROUPS, uuid }, payload),

  [MS_ACTIONS.AAPROJECT.STAKEHOLDERS.GET_GROUP_DETAILS_BY_UUIDS]: (
    uuid,
    payload,
    sendCommand
  ) =>
    sendCommand(
      { cmd: AAJobs.STAKEHOLDERS.GET_GROUP_DETAILS_BY_UUIDS, uuid },
      payload
    ),

  [MS_ACTIONS.AAPROJECT.STAKEHOLDERS.GET_ONE_GROUP]: (
    uuid,
    payload,
    sendCommand
  ) => sendCommand({ cmd: AAJobs.STAKEHOLDERS.GET_ONE_GROUP, uuid }, payload),

  [MS_ACTIONS.AAPROJECT.STAKEHOLDERS.ADD_GROUP]: (
    uuid,
    payload,
    sendCommand
  ) => {
    payload.appId = uuid || payload.appId;
    return sendCommand({ cmd: AAJobs.STAKEHOLDERS.ADD_GROUP, uuid }, payload);
  },

  [MS_ACTIONS.AAPROJECT.STAKEHOLDERS.UPDATE_GROUP]: (
    uuid,
    payload,
    sendCommand
  ) => {
    payload.appId = uuid || payload.appId;
    return sendCommand(
      { cmd: AAJobs.STAKEHOLDERS.UPDATE_GROUP, uuid },
      payload
    );
  },

  [MS_ACTIONS.AAPROJECT.STAKEHOLDERS.DELETE_GROUP]: (
    uuid,
    payload,
    sendCommand
  ) => {
    payload.appId = uuid || payload.appId;
    return sendCommand(
      { cmd: AAJobs.STAKEHOLDERS.DELETE_GROUP, uuid },
      payload
    );
  },

  [MS_ACTIONS.AAPROJECT.STAKEHOLDERS.EXPORT_GROUP]: (
    uuid,
    payload,
    sendCommand
  ) => sendCommand({ cmd: AAJobs.STAKEHOLDERS.EXPORT_GROUP, uuid }, payload),
  // **** Stakeholders groups end ******//

  // **** Contract Interactions ****//
  [MS_ACTIONS.AAPROJECT.CONTRACT.INCREASE_BUDEGET]: (
    uuid,
    payload,
    sendCommand
  ) => sendCommand({ cmd: AAJobs.HAZARD_TYPES.GET_ALL, uuid }, payload),
  // **** Contract Interactions  end ****//

  // **** Beneficiary Groups **** //
  [MS_ACTIONS.AAPROJECT.BENEFICIARY.ADD_GROUP]: (uuid, payload, sendCommand) =>
    sendCommand({ cmd: AAJobs.BENEFICIARY.ADD_GROUP, uuid }, payload),

  [MS_ACTIONS.AAPROJECT.BENEFICIARY.GET_ALL_GROUPS]: (
    uuid,
    payload,
    sendCommand
  ) => sendCommand({ cmd: AAJobs.BENEFICIARY.GET_ALL_GROUPS, uuid }, payload),

  [MS_ACTIONS.AAPROJECT.BENEFICIARY.GET_ONE_GROUP]: (
    uuid,
    payload,
    sendCommand
  ) => sendCommand({ cmd: AAJobs.BENEFICIARY.GET_ONE_GROUP, uuid }, payload),

  [MS_ACTIONS.AAPROJECT.BENEFICIARY.GET_SPONSORSHIP_STATUS_FOR_GROUP]: (
    uuid,
    payload,
    sendCommand
  ) =>
    sendCommand(
      { cmd: AAJobs.BENEFICIARY.GET_SPONSORSHIP_STATUS_FOR_GROUP, uuid },
      payload
    ),

  [MS_ACTIONS.AAPROJECT.BENEFICIARY.SPONSOR_BENEFICIARY_GROUP]: (
    uuid,
    payload,
    sendCommand
  ) =>
    sendCommand(
      { cmd: AAJobs.BENEFICIARY.SPONSOR_BENEFICIARY_GROUP, uuid },
      payload
    ),

  [MS_ACTIONS.AAPROJECT.BENEFICIARY.REVOKE_SPONSORSHIP_FOR_GROUP]: (
    uuid,
    payload,
    sendCommand
  ) =>
    sendCommand(
      { cmd: AAJobs.BENEFICIARY.REVOKE_SPONSORSHIP_FOR_GROUP, uuid },
      payload
    ),

  [MS_ACTIONS.AAPROJECT.BENEFICIARY.RETRY_SPONSORSHIP_FOR_GROUP]: (
    uuid,
    payload,
    sendCommand
  ) =>
    sendCommand(
      { cmd: AAJobs.BENEFICIARY.RETRY_SPONSORSHIP_FOR_GROUP, uuid },
      payload
    ),
  // **** Beneficiary Groups end **** //

  // **** fund mgmt ****//
  [MS_ACTIONS.AAPROJECT.BENEFICIARY.VALIDATE_TOKEN_ASSIGNMENT]: (
    uuid,
    payload,
    sendCommand
  ) =>
    sendCommand(
      { cmd: AAJobs.BENEFICIARY.VALIDATE_TOKEN_ASSIGNMENT, uuid },
      payload
    ),

  [MS_ACTIONS.AAPROJECT.BENEFICIARY.RESERVE_TOKEN_TO_GROUP]: (
    uuid,
    payload,
    sendCommand
  ) =>
    sendCommand(
      { cmd: AAJobs.BENEFICIARY.RESERVE_TOKEN_TO_GROUP, uuid },
      payload
    ),

  [MS_ACTIONS.AAPROJECT.BENEFICIARY.SUGGEST_ALLOCATION]: (
    uuid,
    payload,
    sendCommand
  ) =>
    sendCommand(
      { cmd: AAJobs.BENEFICIARY.SUGGEST_ALLOCATION, uuid },
      payload
    ),

  [MS_ACTIONS.AAPROJECT.BENEFICIARY.GET_ALL_TOKEN_RESERVATION]: (
    uuid,
    payload,
    sendCommand
  ) =>
    sendCommand(
      { cmd: AAJobs.BENEFICIARY.GET_ALL_TOKEN_RESERVATION, uuid },
      payload
    ),

  [MS_ACTIONS.AAPROJECT.BENEFICIARY.GET_ONE_TOKEN_RESERVATION]: (
    uuid,
    payload,
    sendCommand
  ) =>
    sendCommand(
      { cmd: AAJobs.BENEFICIARY.GET_ONE_TOKEN_RESERVATION, uuid },
      payload
    ),

  [MS_ACTIONS.AAPROJECT.BENEFICIARY.GET_RESERVATION_STATS]: (
    uuid,
    payload,
    sendCommand
  ) =>
    sendCommand(
      { cmd: AAJobs.BENEFICIARY.GET_RESERVATION_STATS, uuid },
      payload
    ),

  [MS_ACTIONS.AAPROJECT.BENEFICIARY.GET_BALANCE]: (
    uuid,
    payload,
    sendCommand
  ) => sendCommand({ cmd: AAJobs.BENEFICIARY.GET_BALANCE, uuid }, payload),

  [MS_ACTIONS.AAPROJECT.BENEFICIARY.GET_REDEEM_INFO]: (
    uuid,
    payload,
    sendCommand
  ) => sendCommand({ cmd: AAJobs.BENEFICIARY.GET_REDEEM_INFO, uuid }, payload),

  [MS_ACTIONS.AAPROJECT.BENEFICIARY.GET_REDEEM_INFO_INKIND]: (
    uuid,
    payload,
    sendCommand
  ) =>
    sendCommand(
      { cmd: AAJobs.BENEFICIARY.GET_REDEEM_INFO_INKIND, uuid },
      payload
    ),
  [MS_ACTIONS.AAPROJECT.BENEFICIARY.GET_TOKEN_DETAILS]: (
    uuid,
    payload,
    sendCommand
  ) =>
    sendCommand({ cmd: AAJobs.BENEFICIARY.GET_TOKEN_DETAILS, uuid }, payload),

  [MS_ACTIONS.AAPROJECT.BENEFICIARY.GENERATE_QR_PDF]: (
    uuid,
    payload,
    sendCommand
  ) => sendCommand({ cmd: AAJobs.BENEFICIARY.GENERATE_QR_PDF, uuid }, payload),

  [MS_ACTIONS.AAPROJECT.BENEFICIARY.REGENERATE_QR_PDF]: (
    uuid,
    payload,
    sendCommand
  ) =>
    sendCommand({ cmd: AAJobs.BENEFICIARY.REGENERATE_QR_PDF, uuid }, payload),

  [MS_ACTIONS.AAPROJECT.BENEFICIARY.GET_QR_PDF]: (uuid, payload, sendCommand) =>
    sendCommand({ cmd: AAJobs.BENEFICIARY.GET_QR_PDF, uuid }, payload),

  [MS_ACTIONS.AAPROJECT.BENEFICIARY.EXPORT_GROUP_EXCEL]: (
    uuid,
    payload,
    sendCommand
  ) =>
    sendCommand({ cmd: AAJobs.BENEFICIARY.EXPORT_GROUP_EXCEL, uuid }, payload),

  [MS_ACTIONS.AAPROJECT.FUND_MANAGEMENT.ADD_FUND]: (
    uuid,
    payload,
    sendCommand
  ) => {
    payload.appId = uuid || payload.appId;
    return sendCommand({ cmd: AAJobs.FUND_MANAGEMENT.ADD_FUND, uuid }, payload);
  },

  [MS_ACTIONS.AAPROJECT.FUND_MANAGEMENT.TOKEN_DETAILS]: (
    uuid,
    payload,
    sendCommand
  ) =>
    sendCommand({ cmd: AAJobs.FUND_MANAGEMENT.TOKEN_DETAILS, uuid }, payload),

  [MS_ACTIONS.AAPROJECT.FUND_MANAGEMENT.TRANSFER_LIST]: (
    uuid,
    payload,
    sendCommand
  ) =>
    sendCommand({ cmd: AAJobs.FUND_MANAGEMENT.TRANSFER_LIST, uuid }, payload),

  [MS_ACTIONS.AAPROJECT.BENEFICIARY.GET_PAYOUT_MODE]: (
    uuid,
    payload,
    sendCommand
  ) => sendCommand({ cmd: AAJobs.BENEFICIARY.GET_PAYOUT_MODE, uuid }, payload),

  // **** fund mgmt end ****//

  // **** stats ****//
  [MS_ACTIONS.AAPROJECT.STATS.GET_MAP_LOCATION]: (uuid, payload, sendCommand) =>
    sendCommand({ cmd: AAJobs.STATS.GET_MAP_LOCATION, uuid }, payload),

  [MS_ACTIONS.AAPROJECT.STATS.GET_ALL]: (uuid, payload, sendCommand) =>
    sendCommand({ cmd: AAJobs.STATS.GET_ALL, uuid }, payload),

  [MS_ACTIONS.AAPROJECT.STATS.BACK_FILL]: (uuid, payload, sendCommand) =>
    sendCommand({ cmd: AAJobs.STATS.BACK_FILL, uuid }, payload),

  [MS_ACTIONS.AAPROJECT.STATS.GET_ONE]: (uuid, payload, sendCommand) =>
    sendCommand({ cmd: AAJobs.STATS.GET_ONE, uuid }, payload),
  // **** stats end ****//

  // **** daily monitoring start ****//
  [MS_ACTIONS.AAPROJECT.DAILY_MONITORING.ADD]: (uuid, payload, sendCommand) =>
    sendCommand({ cmd: AAJobs.DAILY_MONITORING.ADD, uuid }, payload),

  [MS_ACTIONS.AAPROJECT.DAILY_MONITORING.GET_ALL]: (
    uuid,
    payload,
    sendCommand
  ) => sendCommand({ cmd: AAJobs.DAILY_MONITORING.GET_ALL, uuid }, payload),

  [MS_ACTIONS.AAPROJECT.DAILY_MONITORING.GET_ONE]: (
    uuid,
    payload,
    sendCommand
  ) => sendCommand({ cmd: AAJobs.DAILY_MONITORING.GET_ONE, uuid }, payload),

  [MS_ACTIONS.AAPROJECT.DAILY_MONITORING.UPDATE]: (
    uuid,
    payload,
    sendCommand
  ) => sendCommand({ cmd: AAJobs.DAILY_MONITORING.UPDATE, uuid }, payload),

  [MS_ACTIONS.AAPROJECT.DAILY_MONITORING.REMOVE]: (
    uuid,
    payload,
    sendCommand
  ) => sendCommand({ cmd: AAJobs.DAILY_MONITORING.REMOVE, uuid }, payload),
  // **** daily monitoring end ****//

  // **** Stellar start **** //
  [MS_ACTIONS.AAPROJECT.STELLAR.DISBURSE]: (uuid, payload, sendCommand) =>
    sendCommand({ cmd: AAJobs.STELLAR.DISBURSE, uuid }, payload),

  [MS_ACTIONS.AAPROJECT.STELLAR.SEND_OTP]: (uuid, payload, sendCommand) =>
    sendCommand({ cmd: AAJobs.STELLAR.SEND_OTP, uuid }, payload),

  [MS_ACTIONS.AAPROJECT.STELLAR.SEND_GROUP_OTP]: (uuid, payload, sendCommand) =>
    sendCommand({ cmd: AAJobs.STELLAR.SEND_GROUP_OTP, uuid }, payload),

  [MS_ACTIONS.AAPROJECT.STELLAR.SEND_ASSET]: (uuid, payload, sendCommand) =>
    sendCommand({ cmd: AAJobs.STELLAR.SEND_ASSET_TO_VENDOR, uuid }, payload),

  [MS_ACTIONS.AAPROJECT.STELLAR.SEND_ASSET_WITH_ADDRESS]: (
    uuid,
    payload,
    sendCommand
  ) =>
    sendCommand({ cmd: AAJobs.STELLAR.SEND_ASSET_WITH_ADDRESS, uuid }, payload),

  [MS_ACTIONS.AAPROJECT.STELLAR.TRANSFER_TO_OFFRAMP]: (
    uuid,
    payload,
    sendCommand
  ) => sendCommand({ cmd: AAJobs.STELLAR.TRANSFER_TO_OFFRAMP, uuid }, payload),

  // [MS_ACTIONS.AAPROJECT.STELLAR.GET_WALLET_BY_PHONE]: (
  //   uuid,
  //   payload,
  //   sendCommand
  // ) => sendCommand({ cmd: WalletJobs.GET_WALLET_BY_PHONE }, payload),

  [MS_ACTIONS.AAPROJECT.STELLAR.ADD_ONCHAIN_TRIGGER]: (
    uuid,
    payload,
    sendCommand
  ) => sendCommand({ cmd: AAJobs.STELLAR.ADD_ONCHAIN_TRIGGER, uuid }, payload),

  [MS_ACTIONS.AAPROJECT.STELLAR.CHECK_TRUSTLINE]: (
    uuid,
    payload,
    sendCommand
  ) => sendCommand({ cmd: AAJobs.STELLAR.CHECK_TRUSTLINE, uuid }, payload),

  [MS_ACTIONS.AAPROJECT.STELLAR.CHECK_BULK_TRUSTLINE]: (
    uuid,
    payload,
    sendCommand
  ) => sendCommand({ cmd: AAJobs.STELLAR.CHECK_BULK_TRUSTLINE, uuid }, payload),

  [MS_ACTIONS.AAPROJECT.STELLAR.TRUSTLINE]: (uuid, payload, sendCommand) =>
    sendCommand({ cmd: AAJobs.STELLAR.FAUCET, uuid }, payload),

  [MS_ACTIONS.AAPROJECT.STELLAR.UPDATE_ONCHAIN_TRIGGER]: (
    uuid,
    payload,
    sendCommand
  ) =>
    sendCommand({ cmd: AAJobs.STELLAR.UPDATE_ONCHAIN_TRIGGER, uuid }, payload),

  [MS_ACTIONS.AAPROJECT.STELLAR.GET_ONCHAIN_TRIGGER]: (
    uuid,
    payload,
    sendCommand
  ) => sendCommand({ cmd: AAJobs.STELLAR.GET_ONCHAIN_TRIGGER, uuid }, payload),

  [MS_ACTIONS.AAPROJECT.STELLAR.GET_STELLAR_STATS]: (
    uuid,
    payload,
    sendCommand
  ) => sendCommand({ cmd: AAJobs.STELLAR.GET_STELLAR_STATS, uuid }, payload),

  [MS_ACTIONS.AAPROJECT.STELLAR.GET_TRANSACTIONS]: (
    uuid,
    payload,
    sendCommand
  ) => sendCommand({ cmd: AAJobs.STELLAR.GET_TRANSACTIONS, uuid }, payload),

  [MS_ACTIONS.AAPROJECT.STELLAR.GET_WALLET_BALANCE]: (
    uuid,
    payload,
    sendCommand
  ) => sendCommand({ cmd: AAJobs.STELLAR.GET_WALLET_BALANCE, uuid }, payload),

  [MS_ACTIONS.AAPROJECT.CHAIN.DISBURSE]: (uuid, payload, sendCommand) =>
    sendCommand({ cmd: AAJobs.CHAIN.DISBURSE, uuid }, payload),

  [MS_ACTIONS.AAPROJECT.CHAIN.SEND_OTP]: (uuid, payload, sendCommand) =>
    sendCommand({ cmd: AAJobs.CHAIN.SEND_OTP, uuid }, payload),

  [MS_ACTIONS.AAPROJECT.CHAIN.SEND_ASSET]: (uuid, payload, sendCommand) =>
    sendCommand({ cmd: AAJobs.CHAIN.SEND_ASSET, uuid }, payload),

  [MS_ACTIONS.AAPROJECT.CHAIN.CHECK_OTP]: (uuid, payload, sendCommand) =>
    sendCommand({ cmd: AAJobs.CHAIN.CHECK_OTP, uuid }, payload),

  [MS_ACTIONS.AAPROJECT.CHAIN.ADD_CVA_EVIDENCE]: (uuid, payload, sendCommand) =>
    sendCommand({ cmd: AAJobs.CHAIN.ADD_CVA_EVIDENCE, uuid }, payload),

  [MS_ACTIONS.AAPROJECT.CHAIN.ADD_INKIND_EVIDENCE]: (uuid, payload, sendCommand) =>
    sendCommand({ cmd: AAJobs.CHAIN.ADD_INKIND_EVIDENCE, uuid }, payload),

  [MS_ACTIONS.AAPROJECT.CHAIN.GET_WALLET_BALANCE]: (
    uuid,
    payload,
    sendCommand
  ) => sendCommand({ cmd: AAJobs.CHAIN.GET_WALLET_BALANCE, uuid }, payload),

  [MS_ACTIONS.AAPROJECT.CHAIN.GET_DISBURSEMENT_STATS]: (
    uuid,
    payload,
    sendCommand
  ) => sendCommand({ cmd: AAJobs.CHAIN.GET_DISBURSEMENT_STATS, uuid }, payload),

  [MS_ACTIONS.AAPROJECT.CHAIN.GET_RAHAT_TOKEN_BALANCE]: (
    uuid,
    payload,
    sendCommand
  ) =>
    sendCommand({ cmd: AAJobs.CHAIN.GET_RAHAT_TOKEN_BALANCE, uuid }, payload),

  // remove after testing
  [MS_ACTIONS.AAPROJECT.STELLAR.INTERNAL_FAUCET_TRUSTLINE]: (
    uuid,
    payload,
    sendCommand
  ) =>
    sendCommand(
      { cmd: AAJobs.STELLAR.INTERNAL_FAUCET_TRUSTLINE, uuid },
      payload
    ),

  [MS_ACTIONS.AAPROJECT.STELLAR.GET_VENDOR_STATS]: (
    uuid,
    payload,
    sendCommand
  ) => {
    payload.appId = uuid || payload.appId;
    return sendCommand({ cmd: AAJobs.STELLAR.GET_VENDOR_STATS, uuid }, payload);
  },

  [MS_ACTIONS.AAPROJECT.STELLAR.GET_REDEMPTION_REQUEST]: (
    uuid,
    payload,
    sendCommand
  ) => {
    payload.appId = uuid || payload.appId;
    return sendCommand({ cmd: AAJobs.STELLAR.GET_REDEMPTION_REQUEST, uuid }, payload);
  },

  [MS_ACTIONS.AAPROJECT.STELLAR.RAHAT_FAUCET]: (uuid, payload, sendCommand) =>
    sendCommand({ cmd: AAJobs.STELLAR.RAHAT_FAUCET, uuid }, payload),

  // **** Stellar end **** //

  // **** Approvals start **** //
  [MS_ACTIONS.AAPROJECT.APPROVALS.LIST]: (uuid, payload, sendCommand) =>
    sendCommand({ cmd: AAJobs.APPROVALS.LIST, uuid }, { ...payload, appId: uuid }),

  [MS_ACTIONS.AAPROJECT.APPROVALS.GET]: (uuid, payload, sendCommand) =>
    sendCommand({ cmd: AAJobs.APPROVALS.GET, uuid }, { ...payload, appId: uuid }),

  [MS_ACTIONS.AAPROJECT.APPROVALS.APPROVE]: (uuid, payload, sendCommand) =>
    sendCommand(
      { cmd: AAJobs.APPROVALS.APPROVE, uuid },
      { ...payload, appId: uuid }
    ),

  [MS_ACTIONS.AAPROJECT.APPROVALS.REJECT]: (uuid, payload, sendCommand) =>
    sendCommand(
      { cmd: AAJobs.APPROVALS.REJECT, uuid },
      { ...payload, appId: uuid }
    ),
  // **** Approvals end **** //

  // **** Payout start **** //
  [MS_ACTIONS.AAPROJECT.PAYOUT.CREATE]: (uuid, payload, sendCommand) => {
    payload.appId = uuid || payload.appId;
    return sendCommand({ cmd: AAJobs.PAYOUT.CREATE, uuid }, payload);
  },
  [MS_ACTIONS.AAPROJECT.PAYOUT.LIST]: (uuid, payload, sendCommand) =>
    sendCommand({ cmd: AAJobs.PAYOUT.LIST, uuid }, payload),

  [MS_ACTIONS.AAPROJECT.PAYOUT.GET]: (uuid, payload, sendCommand) =>
    sendCommand({ cmd: AAJobs.PAYOUT.GET, uuid }, payload),

  [MS_ACTIONS.AAPROJECT.PAYOUT.UPDATE]: (uuid, payload, sendCommand) => {
    payload.appId = uuid || payload.appId;
    return sendCommand({ cmd: AAJobs.PAYOUT.UPDATE, uuid }, payload);
  },

  [MS_ACTIONS.AAPROJECT.PAYOUT.ASSIGN_TOKEN]: (uuid, payload, sendCommand) => {
    payload.appId = uuid || payload.appId;
    return sendCommand({ cmd: AAJobs.PAYOUT.ASSIGN_TOKEN, uuid }, payload);
  },

  [MS_ACTIONS.AAPROJECT.PAYOUT.GET_PAYMENT_PROVIDERS]: (
    uuid,
    payload,
    sendCommand
  ) => sendCommand({ cmd: AAJobs.PAYOUT.GET_PAYMENT_PROVIDERS, uuid }, payload),

  [MS_ACTIONS.AAPROJECT.PAYOUT.SEND_OTP]: (uuid, payload, sendCommand) => {
    payload.appId = uuid || payload.appId;
    return sendCommand({ cmd: AAJobs.PAYOUT.SEND_OTP, uuid }, payload);
  },

  [MS_ACTIONS.AAPROJECT.PAYOUT.TRIGGER_PAYOUT]: (
    uuid,
    payload,
    sendCommand
  ) => {
    payload.appId = uuid || payload.appId;
    return sendCommand({ cmd: AAJobs.PAYOUT.TRIGGER_PAYOUT, uuid }, payload);
  },

  [MS_ACTIONS.AAPROJECT.PAYOUT.TRIGGER_FAILED_PAYOUT_REQUEST]: (
    uuid,
    payload,
    sendCommand
  ) => {
    payload.appId = uuid || payload.appId;
    return sendCommand(
      { cmd: AAJobs.PAYOUT.TRIGGER_FAILED_PAYOUT_REQUEST, uuid },
      payload
    );
  },

  [MS_ACTIONS.AAPROJECT.PAYOUT.TRIGGER_ONE_FAILED_PAYOUT_REQUEST]: (
    uuid,
    payload,
    sendCommand
  ) => {
    payload.appId = uuid || payload.appId;
    return sendCommand(
      { cmd: AAJobs.PAYOUT.TRIGGER_ONE_FAILED_PAYOUT_REQUEST, uuid },
      payload
    );
  },

  [MS_ACTIONS.AAPROJECT.PAYOUT.GET_PAYOUT_LOGS]: (uuid, payload, sendCommand) =>
    sendCommand({ cmd: AAJobs.PAYOUT.GET_PAYOUT_LOGS, uuid }, payload),

  [MS_ACTIONS.AAPROJECT.PAYOUT.GET_PAYOUT_LOG]: (uuid, payload, sendCommand) =>
    sendCommand({ cmd: AAJobs.PAYOUT.GET_PAYOUT_LOG, uuid }, payload),

  [MS_ACTIONS.AAPROJECT.PAYOUT.GET_PAYOUT_DETAILS]: (
    uuid,
    payload,
    sendCommand
  ) => sendCommand({ cmd: AAJobs.PAYOUT.GET_PAYOUT_DETAILS, uuid }, payload),

  [MS_ACTIONS.AAPROJECT.PAYOUT.GET_PAYOUT_STATS]: (
    uuid,
    payload,
    sendCommand
  ) => sendCommand({ cmd: AAJobs.PAYOUT.GET_STATS, uuid }, payload),

  [MS_ACTIONS.AAPROJECT.PAYOUT.EXPORT_PAYOUT_LOGS]: (
    uuid,
    payload,
    sendCommand
  ) => {
    payload.appId = uuid || payload.appId;
    return sendCommand(
      { cmd: AAJobs.PAYOUT.EXPORT_PAYOUT_LOGS, uuid },
      payload
    );
  },

  [MS_ACTIONS.AAPROJECT.PAYOUT.VERIFY_MANUAL_PAYOUT]: (
    uuid,
    payload,
    sendCommand
  ) => {
    payload.appId = uuid || payload.appId;
    return sendCommand(
      { cmd: AAJobs.PAYOUT.VERIFY_MANUAL_PAYOUT, uuid },
      payload
    );
  },

  [MS_ACTIONS.AAPROJECT.PAYOUT.COMPLETE_PAYOUT]: (
    uuid,
    payload,
    sendCommand
  ) => {
    payload.appId = uuid || payload.appId;
    return sendCommand({ cmd: AAJobs.PAYOUT.COMPLETE_PAYOUT, uuid }, payload);
  },

  [MS_ACTIONS.AAPROJECT.PAYOUT.EXPORT_PAYOUT_LOGS_PDF_FILE]: (
    uuid,
    payload,
    sendCommand
  ) => {
    payload.appId = uuid || payload.appId;
    return sendCommand(
      { cmd: AAJobs.PAYOUT.EXPORT_PAYOUT_LOGS_PDF_FILE, uuid },
      payload
    );
  },
  // **** Payout end **** //
  [MS_ACTIONS.AAPROJECT.DASHBOARD_REPORTS.LIST_REPORTS]: (
    uuid,
    payload,
    sendCommand
  ) => {
    payload.appId = uuid || payload.appId;
    return sendCommand(
      { cmd: AAJobs.DASHBOARD_REPORTS.LIST_REPORTS, uuid },
      payload
    );
  },
  [MS_ACTIONS.AAPROJECT.DASHBOARD_REPORTS.EXPORT_FILE]: (
    uuid,
    payload,
    sendCommand
  ) => {
    payload.appId = uuid || payload.appId;
    return sendCommand(
      { cmd: AAJobs.DASHBOARD_REPORTS.EXPORT_FILE, uuid },
      payload
    );
  },
  // **** Inkind start **** //
  [MS_ACTIONS.AAPROJECT.INKIND.CREATE]: (uuid, payload, sendCommand) => {
    payload.appId = uuid || payload.appId;
    return sendCommand({ cmd: AAJobs.INKIND.CREATE, uuid }, payload);
  },

  [MS_ACTIONS.AAPROJECT.INKIND.GET_ONE]: (uuid, payload, sendCommand) =>
    sendCommand({ cmd: AAJobs.INKIND.GET_ONE, uuid }, payload),

  [MS_ACTIONS.AAPROJECT.INKIND.GET]: (uuid, payload, sendCommand) =>
    sendCommand({ cmd: AAJobs.INKIND.GET, uuid }, payload),

  [MS_ACTIONS.AAPROJECT.INKIND.GET_SUMMARY]: (uuid, payload, sendCommand) =>
    sendCommand({ cmd: AAJobs.INKIND.GET_SUMMARY, uuid }, payload),

  [MS_ACTIONS.AAPROJECT.INKIND.UPDATE]: (uuid, payload, sendCommand) => {
    payload.appId = uuid || payload.appId;
    return sendCommand({ cmd: AAJobs.INKIND.UPDATE, uuid }, payload);
  },

  [MS_ACTIONS.AAPROJECT.INKIND.DELETE]: (uuid, payload, sendCommand) => {
    payload.appId = uuid || payload.appId;
    return sendCommand({ cmd: AAJobs.INKIND.DELETE, uuid }, payload);
  },

  [MS_ACTIONS.AAPROJECT.INKIND.ADD_INKIND_STOCK]: (
    uuid,
    payload,
    sendCommand
  ) => {
    payload.appId = uuid || payload.appId;
    return sendCommand({ cmd: AAJobs.INKIND.ADD_INKIND_STOCK, uuid }, payload);
  },

  [MS_ACTIONS.AAPROJECT.INKIND.GET_ALL_STOCK_MOVEMENTS]: (
    uuid,
    payload,
    sendCommand
  ) =>
    sendCommand({ cmd: AAJobs.INKIND.GET_ALL_STOCK_MOVEMENTS, uuid }, payload),

  [MS_ACTIONS.AAPROJECT.INKIND.REMOVE_INKIND_STOCK]: (
    uuid,
    payload,
    sendCommand
  ) => {
    payload.appId = uuid || payload.appId;
    return sendCommand(
      { cmd: AAJobs.INKIND.REMOVE_INKIND_STOCK, uuid },
      payload
    );
  },

  [MS_ACTIONS.AAPROJECT.INKIND.ASSIGN_GROUP_INKIND]: (
    uuid,
    payload,
    sendCommand
  ) => {
    payload.appId = uuid || payload.appId;
    return sendCommand(
      { cmd: AAJobs.INKIND.ASSIGN_GROUP_INKIND, uuid },
      payload
    );
  },

  [MS_ACTIONS.AAPROJECT.INKIND.GET_BY_GROUP]: (uuid, payload, sendCommand) =>
    sendCommand({ cmd: AAJobs.INKIND.GET_BY_GROUP, uuid }, payload),

  [MS_ACTIONS.AAPROJECT.INKIND.GET_UNASSIGNED_GROUP_INKIND]: (
    uuid,
    payload,
    sendCommand
  ) =>
    sendCommand(
      { cmd: AAJobs.INKIND.GET_UNASSIGNED_GROUP_INKIND, uuid },
      payload
    ),

  [MS_ACTIONS.AAPROJECT.INKIND.GET_AVAILABLE_INKIND_FOR_BENEFICIARY]: (
    uuid,
    payload,
    sendCommand
  ) =>
    sendCommand(
      { cmd: AAJobs.INKIND.GET_AVAILABLE_INKIND_FOR_BENEFICIARY, uuid },
      payload
    ),

  [MS_ACTIONS.AAPROJECT.INKIND.BENEFICIARY_INKIND_REDEEM]: (
    uuid,
    payload,
    sendCommand
  ) =>
    sendCommand(
      { cmd: AAJobs.INKIND.BENEFICIARY_INKIND_REDEEM, uuid },
      payload
    ),

  [MS_ACTIONS.AAPROJECT.INKIND.GET_GROUP_INKIND_LOGS]: (
    uuid,
    payload,
    sendCommand
  ) => sendCommand({ cmd: AAJobs.INKIND.GET_GROUP_INKIND_LOGS, uuid }, payload),

  [MS_ACTIONS.AAPROJECT.INKIND.GET_GROUP_INKIND_LOGS_BY_VENDOR]: (
    uuid,
    payload,
    sendCommand
  ) =>
    sendCommand(
      { cmd: AAJobs.INKIND.GET_GROUP_INKIND_LOGS_BY_VENDOR, uuid },
      payload
    ),

  [MS_ACTIONS.AAPROJECT.INKIND.GET_LOGS_DETAILS_BY_VENDOR]: (
    uuid,
    payload,
    sendCommand
  ) =>
    sendCommand(
      { cmd: AAJobs.INKIND.GET_LOGS_DETAILS_BY_VENDOR, uuid },
      payload
    ),
  [MS_ACTIONS.AAPROJECT.INKIND.GET_LOGS_DETAILS_BY_TX_HASH]: (
    uuid,
    payload,
    sendCommand
  ) =>
    sendCommand(
      { cmd: AAJobs.INKIND.GET_LOGS_DETAILS_BY_TX_HASH, uuid },
      payload
    ),

  [MS_ACTIONS.AAPROJECT.INKIND.SEND_BENEFICIARY_OTP]: (
    uuid,
    payload,
    sendCommand
  ) => sendCommand({ cmd: AAJobs.INKIND.SEND_BENEFICIARY_OTP, uuid }, payload),

  [MS_ACTIONS.AAPROJECT.INKIND.VALIDATE_BENEFICIARY_OTP]: (
    uuid,
    payload,
    sendCommand
  ) =>
    sendCommand({ cmd: AAJobs.INKIND.VALIDATE_BENEFICIARY_OTP, uuid }, payload),

  [MS_ACTIONS.AAPROJECT.INKIND.BENEFICIARY_INKIND_DETAILS]: (
    uuid,
    payload,
    sendCommand
  ) =>
    sendCommand(
      { cmd: AAJobs.INKIND.BENEFICIARY_INKIND_DETAILS, uuid },
      payload
    ),

  [MS_ACTIONS.AAPROJECT.INKIND.GET_OFFLINE_BENEFICIARY_INKIND_BY_VENDOR]: (
    uuid,
    payload,
    sendCommand
  ) =>
    sendCommand(
      { cmd: AAJobs.INKIND.GET_OFFLINE_BENEFICIARY_INKIND_BY_VENDOR, uuid },
      payload
    ),

  [MS_ACTIONS.AAPROJECT.INKIND.REDEEM_OFFLINE_INKIND_BY_VENDOR]: (
    uuid,
    payload,
    sendCommand
  ) =>
    sendCommand(
      { cmd: AAJobs.INKIND.REDEEM_OFFLINE_INKIND_BY_VENDOR, uuid },
      payload
    ),

  [MS_ACTIONS.AAPROJECT.INKIND.GET_VENDOR_AVAILABLE_INKIND_DETAILS]: (
    uuid,
    payload,
    sendCommand
  ) => {
    payload.appId = uuid || payload.appId;
    return sendCommand(
      { cmd: AAJobs.INKIND.GET_VENDOR_AVAILABLE_INKIND_DETAILS, uuid },
      payload
    );
  },

  [MS_ACTIONS.AAPROJECT.INKIND.CREATE_VENDOR_REDEMPTION]: (
    uuid,
    payload,
    sendCommand
  ) => {
    payload.appId = uuid || payload.appId;
    return sendCommand({ cmd: AAJobs.INKIND.CREATE_VENDOR_REDEMPTION, uuid }, payload);
  },

  [MS_ACTIONS.AAPROJECT.INKIND.GET_VENDOR_REDEMPTIONS]: (
    uuid,
    payload,
    sendCommand
  ) => {
    payload.appId = uuid || payload.appId;
    return sendCommand({ cmd: AAJobs.INKIND.GET_VENDOR_REDEMPTIONS, uuid }, payload);
  },

  [MS_ACTIONS.AAPROJECT.INKIND.UPDATE_VENDOR_REDEMPTION_STATUS]: (
    uuid,
    payload,
    sendCommand
  ) => {
    payload.appId = uuid || payload.appId;
    return sendCommand(
      { cmd: AAJobs.INKIND.UPDATE_VENDOR_REDEMPTION_STATUS, uuid },
      payload
    );
  },

  [MS_ACTIONS.AAPROJECT.INKIND.UPDATE_VENDOR_REDEMPTION_TX_HASH]: (
    uuid,
    payload,
    sendCommand
  ) => {
    payload.appId = uuid || payload.appId;
    return sendCommand(
      { cmd: AAJobs.INKIND.UPDATE_VENDOR_REDEMPTION_TX_HASH, uuid },
      payload
    );
  },

  // **** grievance start **** //
  [MS_ACTIONS.AAPROJECT.GRIEVANCES.CREATE]: (uuid, payload, sendCommand) => {
    payload.appId = uuid || payload.appId;
    return sendCommand({ cmd: AAJobs.GRIEVANCES.CREATE, uuid }, payload);
  },

  [MS_ACTIONS.AAPROJECT.GRIEVANCES.LIST]: (uuid, payload, sendCommand) => {
    payload.appId = uuid || payload.appId;
    return sendCommand({ cmd: AAJobs.GRIEVANCES.LIST, uuid }, payload);
  },

  [MS_ACTIONS.AAPROJECT.GRIEVANCES.GET]: (uuid, payload, sendCommand) => {
    payload.appId = uuid || payload.appId;
    return sendCommand({ cmd: AAJobs.GRIEVANCES.GET, uuid }, payload);
  },

  [MS_ACTIONS.AAPROJECT.GRIEVANCES.UPDATE]: (uuid, payload, sendCommand) => {
    payload.appId = uuid || payload.appId;
    return sendCommand({ cmd: AAJobs.GRIEVANCES.UPDATE, uuid }, payload);
  },

  [MS_ACTIONS.AAPROJECT.GRIEVANCES.UPDATE_STATUS]: (
    uuid,
    payload,
    sendCommand
  ) => {
    payload.appId = uuid || payload.appId;
    return sendCommand({ cmd: AAJobs.GRIEVANCES.UPDATE_STATUS, uuid }, payload);
  },

  [MS_ACTIONS.AAPROJECT.GRIEVANCES.REMOVE]: (uuid, payload, sendCommand) => {
    payload.appId = uuid || payload.appId;
    return sendCommand({ cmd: AAJobs.GRIEVANCES.REMOVE, uuid }, payload);
  },

  [MS_ACTIONS.AAPROJECT.GRIEVANCES.GET_OVERVIEW_STATS]: (
    uuid,
    payload,
    sendCommand
  ) => {
    payload.appId = uuid || payload.appId;
    return sendCommand(
      { cmd: AAJobs.GRIEVANCES.GET_OVERVIEW_STATS, uuid },
      payload
    );
  },
  // **** grievance end **** //

  // **** ivr templates start **** //
  [MS_ACTIONS.AAPROJECT.IVR_TEMPLATES.CREATE]: (uuid, payload, sendCommand) =>
    sendCommand({ cmd: AAJobs.IVR_TEMPLATES.CREATE, uuid }, payload),

  [MS_ACTIONS.AAPROJECT.IVR_TEMPLATES.LIST]: (uuid, payload, sendCommand) =>
    sendCommand({ cmd: AAJobs.IVR_TEMPLATES.LIST, uuid }, payload),

  [MS_ACTIONS.AAPROJECT.IVR_TEMPLATES.GET]: (uuid, payload, sendCommand) =>
    sendCommand({ cmd: AAJobs.IVR_TEMPLATES.GET, uuid }, payload),

  [MS_ACTIONS.AAPROJECT.IVR_TEMPLATES.UPDATE]: (uuid, payload, sendCommand) =>
    sendCommand({ cmd: AAJobs.IVR_TEMPLATES.UPDATE, uuid }, payload),

  [MS_ACTIONS.AAPROJECT.IVR_TEMPLATES.DELETE]: (uuid, payload, sendCommand) =>
    sendCommand({ cmd: AAJobs.IVR_TEMPLATES.DELETE, uuid }, payload),

  [MS_ACTIONS.AAPROJECT.IVR_TEMPLATES.SEND_TEST_CALL]: (
    uuid,
    payload,
    sendCommand
  ) => sendCommand({ cmd: AAJobs.IVR_TEMPLATES.SEND_TEST_CALL, uuid }, payload),
  // **** ivr templates end **** //

  // **** bank scrape start **** //
  [MS_ACTIONS.AAPROJECT.BANK_SCRAPE.HBL_ACCOUNTS]: (
    uuid,
    payload,
    sendCommand
  ) => sendCommand({ cmd: AAJobs.BANK_SCRAPE.HBL_ACCOUNTS, uuid }, payload),

  [MS_ACTIONS.AAPROJECT.BANK_SCRAPE.HBL_TRANSACTIONS]: (
    uuid,
    payload,
    sendCommand
  ) => sendCommand({ cmd: AAJobs.BANK_SCRAPE.HBL_TRANSACTIONS, uuid }, payload),

  [MS_ACTIONS.AAPROJECT.BANK_SCRAPE.CZBIL_ACCOUNTS]: (
    uuid,
    payload,
    sendCommand
  ) => sendCommand({ cmd: AAJobs.BANK_SCRAPE.CZBIL_ACCOUNTS, uuid }, payload),

  [MS_ACTIONS.AAPROJECT.BANK_SCRAPE.CZBIL_TRANSACTIONS]: (
    uuid,
    payload,
    sendCommand
  ) =>
    sendCommand({ cmd: AAJobs.BANK_SCRAPE.CZBIL_TRANSACTIONS, uuid }, payload),
  // **** bank scrape end **** //

  // **** cash tracker start **** //
  [MS_ACTIONS.AAPROJECT.CASH_TRACKER.EXECUTE_ACTION]: (
    uuid,
    payload,
    sendCommand
  ) => sendCommand({ cmd: AAJobs.CASH_TRACKER.EXECUTE_ACTION, uuid }, payload),

  [MS_ACTIONS.AAPROJECT.CASH_TRACKER.GET_TRANSACTIONS]: (
    uuid,
    payload,
    sendCommand
  ) =>
    sendCommand({ cmd: AAJobs.CASH_TRACKER.GET_TRANSACTIONS, uuid }, payload),

  [MS_ACTIONS.AAPROJECT.CASH_TRACKER.CREATE_BUDGET]: (
    uuid,
    payload,
    sendCommand
  ) => sendCommand({ cmd: AAJobs.CASH_TRACKER.CREATE_BUDGET, uuid }, payload),

  // **** cash tracker end **** //

  // **** inkind tracker start **** //
  [MS_ACTIONS.AAPROJECT.INKIND_TRACKER.EXECUTE_ACTION]: (
    uuid,
    payload,
    sendCommand
  ) =>
    sendCommand({ cmd: AAJobs.INKIND_TRACKER.EXECUTE_ACTION, uuid }, payload),

  [MS_ACTIONS.AAPROJECT.INKIND_TRACKER.GET_TRANSACTIONS]: (
    uuid,
    payload,
    sendCommand
  ) =>
    sendCommand({ cmd: AAJobs.INKIND_TRACKER.GET_TRANSACTIONS, uuid }, payload),
  // **** inkind tracker end **** //

  // **** group cash transfer start **** //
  // Create a group cash transfer group
  [MS_ACTIONS.AAPROJECT.GROUP_CASH_TRANSFER.CREATE]: (
    uuid,
    payload,
    sendCommand
  ) => {
    payload.appId = uuid || payload.appId;
    return sendCommand({ cmd: AAJobs.GROUP_CASH_TRANSFER.CREATE, uuid }, payload);
  },

  // Update details for the group cash transfer group
  [MS_ACTIONS.AAPROJECT.GROUP_CASH_TRANSFER.UPDATE]: (
    uuid,
    payload,
    sendCommand
  ) => {
    payload.appId = uuid || payload.appId;
    return sendCommand({ cmd: AAJobs.GROUP_CASH_TRANSFER.UPDATE, uuid }, payload);
  },

  // Delete the GCT
  [MS_ACTIONS.AAPROJECT.GROUP_CASH_TRANSFER.DELETE]: (
    uuid,
    payload,
    sendCommand
  ) => {
    payload.appId = uuid || payload.appId;
    return sendCommand({ cmd: AAJobs.GROUP_CASH_TRANSFER.DELETE, uuid }, payload);
  },

  // Fetch details for cash transfer group
  [MS_ACTIONS.AAPROJECT.GROUP_CASH_TRANSFER.GET]: (
    uuid,
    payload,
    sendCommand
  ) => {
    payload.appId = uuid || payload.appId;
    return sendCommand({ cmd: AAJobs.GROUP_CASH_TRANSFER.GET, uuid }, payload);
  },

  // Get details of one specific cash transfer group
  [MS_ACTIONS.AAPROJECT.GROUP_CASH_TRANSFER.GET_ONE]: (
    uuid,
    payload,
    sendCommand
  ) => {
    payload.appId = uuid || payload.appId;
    return sendCommand({ cmd: AAJobs.GROUP_CASH_TRANSFER.GET_ONE, uuid }, payload);
  },

  // Allocate fund to a single cash transfer group
  [MS_ACTIONS.AAPROJECT.GROUP_CASH_TRANSFER.ALLOCATE_FUND]: (
    uuid,
    payload,
    sendCommand
  ) => {
    payload.appId = uuid || payload.appId;
    return sendCommand(
      { cmd: AAJobs.GROUP_CASH_TRANSFER.ALLOCATE_FUND, uuid },
      payload
    );
  },

  // Disburse funds for the cash transfer group
  [MS_ACTIONS.AAPROJECT.GROUP_CASH_TRANSFER.DISBURSE]: (
    uuid,
    payload,
    sendCommand
  ) => {
    payload.appId = uuid || payload.appId;
    return sendCommand({ cmd: AAJobs.GROUP_CASH_TRANSFER.DISBURSE, uuid }, payload);
  },

  // Confirm the disbursement of funds for the cash transfer group
  [MS_ACTIONS.AAPROJECT.GROUP_CASH_TRANSFER.CONFIRM_DISBURSE]: (
    uuid,
    payload,
    sendCommand
  ) => {
    payload.appId = uuid || payload.appId;
    return sendCommand(
      { cmd: AAJobs.GROUP_CASH_TRANSFER.CONFIRM_DISBURSE, uuid },
      payload
    );
  },

  // Get all the allocated fund records of the cash transfer groups
  [MS_ACTIONS.AAPROJECT.GROUP_CASH_TRANSFER.GET_RECORDS]: (
    uuid,
    payload,
    sendCommand
  ) => {
    payload.appId = uuid || payload.appId;
    return sendCommand({ cmd: AAJobs.GROUP_CASH_TRANSFER.GET_RECORDS, uuid }, payload);
  },

  // Get one details of the allocated fund for the cash transfer group
  [MS_ACTIONS.AAPROJECT.GROUP_CASH_TRANSFER.GET_ONE_RECORD]: (
    uuid,
    payload,
    sendCommand
  ) => {
    payload.appId = uuid || payload.appId;
    return sendCommand(
      { cmd: AAJobs.GROUP_CASH_TRANSFER.GET_ONE_RECORD, uuid },
      payload
    );
  },

  // Validate bank account of the cash transfer group
  [MS_ACTIONS.AAPROJECT.GROUP_CASH_TRANSFER.VALIDATE_BANK_ACCOUNT]: (
    uuid,
    payload,
    sendCommand
  ) => {
    payload.appId = uuid || payload.appId;
    return sendCommand(
      { cmd: AAJobs.GROUP_CASH_TRANSFER.VALIDATE_BANK_ACCOUNT, uuid },
      payload
    );
  },

  // Get all valid groups which are eligible for assigning funds
  [MS_ACTIONS.AAPROJECT.GROUP_CASH_TRANSFER.GET_ALL_VALID]: (
    uuid,
    payload,
    sendCommand
  ) => {
    payload.appId = uuid || payload.appId;
    return sendCommand(
      { cmd: AAJobs.GROUP_CASH_TRANSFER.GET_ALL_VALID, uuid },
      payload
    );
  },

  // Update the allocation of funds
  [MS_ACTIONS.AAPROJECT.GROUP_CASH_TRANSFER.UPDATE_GROUP_RECORD]: (
    uuid,
    payload,
    sendCommand
  ) => {
    payload.appId = uuid || payload.appId;
    return sendCommand(
      { cmd: AAJobs.GROUP_CASH_TRANSFER.UPDATE_GROUP_RECORD, uuid },
      payload
    );
  },

  [MS_ACTIONS.AAPROJECT.GROUP_CASH_TRANSFER.SEND_OTP]: (
    uuid,
    payload,
    sendCommand
  ) => {
    payload.appId = uuid || payload.appId;
    return sendCommand({ cmd: AAJobs.GROUP_CASH_TRANSFER.SEND_OTP, uuid }, payload);
  },

  // Get an overview data for GCT related queries
  [MS_ACTIONS.AAPROJECT.GROUP_CASH_TRANSFER.GET_GCT_DATA]: (
    uuid,
    payload,
    sendCommand
  ) => {
    payload.appId = uuid || payload.appId;
    return sendCommand(
      { cmd: AAJobs.GROUP_CASH_TRANSFER.GET_GCT_DATA, uuid },
      payload
    );
  },

  // **** group cash transfer end **** //

  // **** Vendor start **** //
  [MS_ACTIONS.AAPROJECT.VENDOR.TEST_OFFLINE_PAYOUT]: (
    uuid,
    payload,
    sendCommand
  ) => {
    payload.appId = uuid || payload.appId;
    return sendCommand({ cmd: AAJobs.VENDOR.TEST_OFFLINE_PAYOUT, uuid }, payload);
  },

  [MS_ACTIONS.AAPROJECT.VENDOR.FETCH_OFFLINE_BENEFICIARIES]: (
    uuid,
    payload,
    sendCommand
  ) => {
    payload.appId = uuid || payload.appId;
    return sendCommand(
      { cmd: AAJobs.VENDOR.FETCH_OFFLINE_BENEFICIARIES, uuid },
      payload
    );
  },

  [MS_ACTIONS.AAPROJECT.VENDOR.SYNC_OFFLINE_DATA]: (
    uuid,
    payload,
    sendCommand
  ) => {
    payload.appId = uuid || payload.appId;
    return sendCommand({ cmd: AAJobs.VENDOR.SYNC_OFFLINE_DATA, uuid }, payload);
  },

  [MS_ACTIONS.AAPROJECT.VENDOR.BATCH_TRANSFER]: (uuid, payload, sendCommand) => {
    payload.appId = uuid || payload.appId;
    return sendCommand({ cmd: AAJobs.VENDOR.BATCH_TRANSFER, uuid }, payload);
  },

  // **** Token Redemption start **** //
  [MS_ACTIONS.AAPROJECT.VENDOR.TOKEN_REDEMPTION.CREATE]: (
    uuid,
    payload,
    sendCommand
  ) => {
    payload.appId = uuid || payload.appId;
    return sendCommand({ cmd: AAJobs.VENDOR.TOKEN_REDEMPTION.CREATE, uuid }, payload);
  },

  [MS_ACTIONS.AAPROJECT.VENDOR.TOKEN_REDEMPTION.GET]: (
    uuid,
    payload,
    sendCommand
  ) => {
    payload.appId = uuid || payload.appId;
    return sendCommand({ cmd: AAJobs.VENDOR.TOKEN_REDEMPTION.GET, uuid }, payload);
  },

  [MS_ACTIONS.AAPROJECT.VENDOR.TOKEN_REDEMPTION.UPDATE_STATUS]: (
    uuid,
    payload,
    sendCommand
  ) => {
    payload.appId = uuid || payload.appId;
    return sendCommand(
      { cmd: AAJobs.VENDOR.TOKEN_REDEMPTION.UPDATE_STATUS, uuid },
      payload
    );
  },

  [MS_ACTIONS.AAPROJECT.VENDOR.TOKEN_REDEMPTION.LIST]: (
    uuid,
    payload,
    sendCommand
  ) => {
    payload.appId = uuid || payload.appId;
    return sendCommand({ cmd: AAJobs.VENDOR.TOKEN_REDEMPTION.LIST, uuid }, payload);
  },

  [MS_ACTIONS.AAPROJECT.VENDOR.TOKEN_REDEMPTION.GET_VENDOR_REDEMPTIONS]: (
    uuid,
    payload,
    sendCommand
  ) => {
    payload.appId = uuid || payload.appId;
    return sendCommand(
      { cmd: AAJobs.VENDOR.TOKEN_REDEMPTION.GET_VENDOR_REDEMPTIONS, uuid },
      payload
    );
  },

  [MS_ACTIONS.AAPROJECT.VENDOR.TOKEN_REDEMPTION.GET_STATS]: (
    uuid,
    payload,
    sendCommand
  ) => {
    payload.appId = uuid || payload.appId;
    return sendCommand(
      { cmd: AAJobs.VENDOR.TOKEN_REDEMPTION.GET_STATS, uuid },
      payload
    );
  },
  // **** Token Redemption end **** //

  // **** Vendor end **** //

  // **** Multisig Start **** //
  [MS_ACTIONS.AAPROJECT.MULTISIG.GET_SAFE_OWNER]: (
    uuid,
    payload,
    sendCommand
  ) => sendCommand({ cmd: AAJobs.MULTISIG.GET_SAFE_OWNER, uuid }, payload),

  [MS_ACTIONS.AAPROJECT.MULTISIG.CREATE_SAFE_TRANSACTION]: (
    uuid,
    payload,
    sendCommand
  ) =>
    sendCommand(
      { cmd: AAJobs.MULTISIG.CREATE_SAFE_TRANSACTION, uuid },
      payload
    ),
  // **** Multisig End **** //

  // *** Settings **** //
  [MS_ACTIONS.MS_SETTINGS.UPDATE_VALUES]: (uuid, payload, sendCommand) =>
    sendCommand({ cmd: AAJobs.SETTINGS.UPDATE_VALUES, uuid }, payload),

  // *** Version — from package.json via readFile (platform aggregates) **** //
  [MS_ACTIONS.AAPROJECT.VERSION.GET]: (uuid, payload, sendCommand) =>
    sendCommand({ cmd: AAJobs.VERSION.GET, uuid }, payload),
};
