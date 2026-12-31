// This Source Code Form is subject to the terms of the Mozilla Public License, v. 2.0.
// If a copy of the MPL was not distributed with this file, You can obtain one at http://mozilla.org/MPL/2.0/.

import {
  BeneficiaryJobs,
  MS_ACTIONS,
  ProjectJobs,
  VendorJobs,
} from '@rahataid/sdk';
import { ProjectActionFunc } from '@rahataid/sdk/project/project.types';

export const elActions: ProjectActionFunc = {
  [MS_ACTIONS.ELPROJECT.UPDATE_STATUS]: (uuid, payload, sendCommand) =>
    sendCommand({ cmd: ProjectJobs.REDEEM_VOUCHER, uuid }, payload),

  [MS_ACTIONS.ELPROJECT.REQUEST_REDEMPTION_BE]: async (
    uuid,
    payload,
    sendCommand
  ) =>
    sendCommand({ cmd: ProjectJobs.REQUEST_REDEMPTION, uuid }, payload, 500000),

  [MS_ACTIONS.ELPROJECT.UPDATE_REDEMPTION]: (uuid, payload, sendCommand) =>
    sendCommand({ cmd: ProjectJobs.UPDATE_REDEMPTION, uuid }, payload, 500000),
  [MS_ACTIONS.ELPROJECT.LIST_REDEMPTION]: (uuid, payload, sendCommand) =>
    sendCommand({ cmd: ProjectJobs.LIST_REDEMPTION, uuid }, payload, 500000),
  [MS_ACTIONS.ELPROJECT.GET_VENDOR_REDEMPTION]: (uuid, payload, sendCommand) =>
    sendCommand(
      { cmd: ProjectJobs.GET_VENDOR_REDEMPTION, uuid },
      payload,
      500000
    ),

  [MS_ACTIONS.ELPROJECT.LIST_BEN_VENDOR_COUNT]: (uuid, payload, sendCommand) =>
    sendCommand(
      { cmd: BeneficiaryJobs.LIST_BEN_VENDOR_COUNT },
      { projectId: uuid },
      500000
    ),

  [MS_ACTIONS.ELPROJECT.GET_ALL_STATS]: (uuid, payload, sendCommand) =>
    sendCommand({ cmd: ProjectJobs.GET_ALL_STATS, uuid }, 500000),

  [MS_ACTIONS.ELPROJECT.GET_VENDOR_STATS]: (uuid, payload, sendCommand) =>
    sendCommand({ cmd: VendorJobs.GET_VENDOR_STATS, uuid }, 500000),

  [MS_ACTIONS.ELPROJECT.CRM.GET_ALL_VENDOR]: (uuid, payload, sendCommand) =>
    sendCommand({ cmd: VendorJobs.LIST, uuid }, payload, 500000),
  [MS_ACTIONS.ELPROJECT.CRM.EXPORT_VENDOR]: (uuid, payload, sendCommand) =>
    sendCommand({ cmd: VendorJobs.EXPORT, uuid }, payload, 500000),
  [MS_ACTIONS.ELPROJECT.CRM.DELETE_VENDOR]: (uuid, payload, sendCommand) =>
    sendCommand({ cmd: VendorJobs.DELETE, uuid }, payload),
  [MS_ACTIONS.ELPROJECT.CRM.UPDATE_VENDOR]: (uuid, payload, sendCommand) =>
    sendCommand({ cmd: VendorJobs.UPDATE, uuid }, payload),
  [MS_ACTIONS.ELPROJECT.CRM.GET_ALL_BENEFICIARY]: (
    uuid,
    payload,
    sendCommand
  ) =>
    sendCommand({ cmd: BeneficiaryJobs.LIST_CONSUMER, uuid }, payload, 500000),
  [MS_ACTIONS.ELPROJECT.CRM.CREATE_TEMPLATE]: (uuid, payload, sendCommand) =>
    sendCommand(
      { cmd: ProjectJobs.CAMPAIGN.CREATE_TEMPLATE, uuid },
      { ...payload },
      500000
    ),
  [MS_ACTIONS.ELPROJECT.CRM.DELETE_TEMPLATE]: (uuid, payload, sendCommand) =>
    sendCommand(
      { cmd: ProjectJobs.CAMPAIGN.DELETE_TEMPLATE, uuid },
      { ...payload },
      500000
    ),
  [MS_ACTIONS.ELPROJECT.CRM.LIST_TEMPLATES]: (uuid, payload, sendCommand) =>
    sendCommand(
      { cmd: ProjectJobs.CAMPAIGN.LIST_TEMPLATES, uuid },
      { ...payload },
      500000
    ),
  [MS_ACTIONS.ELPROJECT.CRM.LIST_AUTOMATION]: (uuid, payload, sendCommand) =>
    sendCommand(
      { cmd: ProjectJobs.CAMPAIGN.LIST_AUTOMATION, uuid },
      { ...payload },
      500000
    ),
  [MS_ACTIONS.ELPROJECT.CRM.TOGGLE_AUTOMATION]: (uuid, payload, sendCommand) =>
    sendCommand(
      { cmd: ProjectJobs.CAMPAIGN.TOGGLE_AUTOMATION, uuid },
      { ...payload },
      500000
    ),
  [MS_ACTIONS.ELPROJECT.CRM.CREATE_AUTOMATION]: (uuid, payload, sendCommand) =>
    sendCommand(
      { cmd: ProjectJobs.CAMPAIGN.CREATE_AUTOMATION, uuid },
      { ...payload },
      500000
    ),
  [MS_ACTIONS.ELPROJECT.CRM.UPDATE_AUTOMATION]: (uuid, payload, sendCommand) =>
    sendCommand(
      { cmd: ProjectJobs.CAMPAIGN.UPDATE_AUTOMATION, uuid },
      { ...payload },
      500000
    ),
  [MS_ACTIONS.ELPROJECT.CRM.GET_AUTOMATION]: (uuid, payload, sendCommand) =>
    sendCommand(
      { cmd: ProjectJobs.CAMPAIGN.GET_AUTOMATION, uuid },
      { ...payload },
      500000
    ),
  [MS_ACTIONS.ELPROJECT.CRM.DELETE_AUTOMATION]: (uuid, payload, sendCommand) =>
    sendCommand(
      { cmd: ProjectJobs.CAMPAIGN.DELETE_AUTOMATION, uuid },
      { ...payload },
      500000
    ),
  [MS_ACTIONS.ELPROJECT.CRM.GET_FAILED_BATCH]: (uuid, payload, sendCommand) =>
    sendCommand({ cmd: VendorJobs.LIST_FAILED_BATCH, uuid }, payload, 500000),
  [MS_ACTIONS.ELPROJECT.CRM.GET_ONE_FAILED_BATCH]: (
    uuid,
    payload,
    sendCommand
  ) =>
    sendCommand(
      { cmd: VendorJobs.GET_ONE_FAILED_BATCH, uuid },
      payload,
      500000
    ),

  [MS_ACTIONS.ELPROJECT.CRM.RETRY_IMPORT]: (uuid, payload, sendCommand) =>
    sendCommand({ cmd: VendorJobs.RETRY_IMPORT, uuid }, payload, 500000),

  [MS_ACTIONS.ELPROJECT.CRM.DELETE_FAILED_BATCH]: (
    uuid,
    payload,
    sendCommand
  ) =>
    sendCommand({ cmd: VendorJobs.DELETE_FAILED_BATCH, uuid }, payload, 500000),

  [MS_ACTIONS.ELPROJECT.CRM.SYNC_TEMPLATES]: (uuid, payload, sendCommand) =>
    sendCommand(
      { cmd: ProjectJobs.CAMPAIGN.SYNC_TEMPLATES, uuid },
      { ...payload },
      500000
    ),
  [MS_ACTIONS.ELPROJECT.CRM.CREATE_CAMPAIGN]: (uuid, payload, sendCommand) =>
    sendCommand(
      { cmd: ProjectJobs.CAMPAIGN.CREATE_CAMPAIGN, uuid },
      { ...payload },
      500000
    ),
  [MS_ACTIONS.ELPROJECT.CRM.GET_ALL_CAMPAIGN]: (uuid, payload, sendCommand) =>
    sendCommand(
      { cmd: ProjectJobs.CAMPAIGN.LIST_CAMPAIGN, uuid },
      { ...payload },
      500000
    ),
  [MS_ACTIONS.ELPROJECT.CRM.GET_CAMPAIGN]: (uuid, payload, sendCommand) =>
    sendCommand(
      { cmd: ProjectJobs.CAMPAIGN.FINDONE_CAMPAIGN, uuid },
      { ...payload },
      500000
    ),
  [MS_ACTIONS.ELPROJECT.CRM.GET_ALL_TRANSPORT]: (uuid, payload, sendCommand) =>
    sendCommand(
      { cmd: ProjectJobs.CAMPAIGN.GET_ALL_TRANSPORT, uuid },
      { ...payload },
      500000
    ),

  [MS_ACTIONS.ELPROJECT.CRM.SEND_CAMPAIGN_EXCEL]: (uuid, payload, sendCommand) =>
    sendCommand(
      { cmd: ProjectJobs.CAMPAIGN.TRIGGER_CAMPAIGN_EXCEL, uuid },
      { ...payload },
      500000
    ),
  [MS_ACTIONS.ELPROJECT.CRM.DELETE_CAMPAIGN]: (uuid, payload, sendCommand) =>
    sendCommand(
      { cmd: ProjectJobs.CAMPAIGN.REMOVE_CAMPAIGN, uuid },
      { ...payload },
      500000
    ),
  [MS_ACTIONS.ELPROJECT.CRM.TRIGGER_CAMPAIGN]: (uuid, payload, sendCommand) =>
    sendCommand(
      { cmd: ProjectJobs.CAMPAIGN.TRIGGER_CAMPAIGN, uuid },
      { ...payload },
      500000
    ),

  [MS_ACTIONS.ELPROJECT.CRM.BROADCAST_COUNT]: (uuid, payload, sendCommand) =>
    sendCommand(
      { cmd: ProjectJobs.CAMPAIGN.BROADCAST_COUNT, uuid },
      { ...payload },
      500000
    ),

  [MS_ACTIONS.ELPROJECT.CRM.SESSION_BROADCASTS]: (uuid, payload, sendCommand) =>
    sendCommand(
      { cmd: ProjectJobs.CAMPAIGN.LIST_SESSION_BROADCASTS, uuid },
      { ...payload },
      500000
    ),

  [MS_ACTIONS.ELPROJECT.CRM.LOGS_FOR_SESSIONS]: (uuid, payload, sendCommand) =>
    sendCommand(
      { cmd: ProjectJobs.CAMPAIGN.LIST_LOGS_FOR_SESSIONS, uuid },
      { ...payload },
      500000
    ),

  [MS_ACTIONS.ELPROJECT.CRM.RETRY_SESSION]: (uuid, payload, sendCommand) =>
    sendCommand(
      { cmd: ProjectJobs.CAMPAIGN.RETRY_SESSION, uuid },
      { ...payload },
      500000
    ),

  [MS_ACTIONS.ELPROJECT.CRM.GET_AUTOMATION_DETAIL]: (
    uuid,
    payload,
    sendCommand
  ) =>
    sendCommand(
      { cmd: ProjectJobs.CAMPAIGN.GET_AUTOMATION_DETAIL, uuid },
      { ...payload },
      500000
    ),

  [MS_ACTIONS.ELPROJECT.CRM.REFRESH_COMMUNICATION_STATS]: (
    uuid,
    payload,
    sendCommand
  ) =>
    sendCommand(
      { cmd: ProjectJobs.CAMPAIGN.REFRESH_COMMUNICATION_STATS, uuid },
      { ...payload },
      500000
    ),

  [MS_ACTIONS.ELPROJECT.CRM.BACKFILL_DELIVERIES]: (uuid, payload, sendCommand) =>
    sendCommand(
      { cmd: ProjectJobs.CAMPAIGN.BACKFILL_DELIVERIES, uuid },
      { ...payload },
      500000
    ),
};
