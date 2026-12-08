import { MS_ACTIONS } from '@rahataid/sdk';
import { ProjectActionFunc } from '@rahataid/sdk/project/project.types';

export const MS_TRIGGERS_JOBS = {
  TRIGGER: {
    DEV_ONLY: 'ms.jobs.triggers.devOnly',
    GET_ALL: 'ms.jobs.triggers.getAll',
    GET_ONE: 'ms.jobs.triggers.getOne',
    ADD: 'ms.jobs.triggers.add',
    UPDATE: 'ms.jobs.triggers.update',
    UPDATE_TRANSACTION: 'ms.jobs.triggers.updateTransaction',
    REMOVE: 'ms.jobs.triggers.remove',
    ACTIVATE: 'ms.jobs.triggers.activate',
    GET_BY_LOCATION: 'ms.jobs.triggers.getByLocation',
  },

  CALLBACKS: {
    ADD: 'ms.jobs.triggers.callbacks.add',
    GET_ALL: 'ms.jobs.triggers.callbacks.getAll',
    GET_ONE: 'ms.jobs.triggers.callbacks.getOne',
    UPDATE: 'ms.jobs.triggers.callbacks.update',
    REMOVE: 'ms.jobs.triggers.callbacks.remove',
    GET_LOGS: 'ms.jobs.triggers.callbacks.getLogs',
    REPLAY: 'ms.jobs.triggers.callbacks.replay',
  },

  PHASES: {
    CREATE: 'ms.jobs.phases.create',
    GET_ONE: 'ms.jobs.phases.getOne',
    GET_ALL: 'ms.jobs.phases.getAll',
    GET_STATS: 'ms.jobs.phases.getStats',
    ADD_TRIGGERS: 'ms.jobs.phases.addTriggers',
    REVERT_PHASE: 'ms.jobs.phases.revertPhase',
    GET_BY_LOCATION: 'ms.jobs.phases.getByLocation',
    ACTIVATE: 'ms.jobs.phases.activate',
    CONFIGURE_THRESHOLD: 'ms.jobs.phase.configureThreshold',
    CONFIGURE_EXTENDED_LOGIC: 'ms.jobs.phases.configureExtendedLogic',
    GET_EXTENDED_LOGIC: 'ms.jobs.phases.getExtendedLogic',
    REMOVE_EXTENDED_LOGIC: 'ms.jobs.phases.removeExtendedLogic',
    UPDATE: 'ms.jobs.phases.update',
    DELETE: 'ms.jobs.phases.delete',
    GET_PHASE_PAYOUT_STATUS: 'ms.jobs.phase.getPhasePayoutStatus',
  },
  REVERT_PHASE: {
    CREATE: 'ms.jobs.revertPhase.create',
    GET_ALL: 'ms.jobs.revertPhase.getAll',
    GET_ONE: 'ms.jobs.revertPhase.getOne',
  },
  RIVER_STATIONS: {
    GET_DHM: 'ms.jobs.riverStations.getDhm',
  },
  WATER_LEVELS: {
    GET_DHM: 'ms.jobs.waterLevels.getDhm',
    GET_DHM_SINGLE_SERIES: 'ms.jobs.waterLevels.getDhmSingleSeries',
    // GET_GLOFAS: 'ms.jobs.waterLevels.getGlofas',
    GET_GFH: 'ms.jobs.waterLevels.getGfh',
  },
  SYNC_FORECAST_DATA: 'ms.jobs.sources-data.syncForecastData',

  RAINFALL_LEVELS: {
    GET_DHM: 'ms.jobs.rainfallLevels.getDhm',
    GET_GLOFAS: 'ms.jobs.rainfallLevels.getGlofas',
  },
  HUMIDITY: {
    GET_DHM: 'ms.jobs.humidity.getDhm',
    GET_DHM_SINGLE_SERIES: 'ms.jobs.humidity.getDhmSingleSeries',
  },
  TEMPERATURE: {
    GET_DHM: 'ms.jobs.temperature.getDhm',
    GET_DHM_SINGLE_SERIES: 'ms.jobs.temperature.getDhmSingleSeries',
  },
  PROB_FLOOD: {
    GET_ALL_GLOFAS: 'ms.jobs.probFlood.getAllGlofas',
    GET_ONE_GLOFAS: 'ms.jobs.probFlood.getOneGlofas',
  },
  ACTIVITIES: {
    GET_ONE: 'ms.jobs.activities.getOne',
    GET_ALL: 'ms.jobs.activities.getAll',
    LIST_PROJECT_SPECIFIC: 'ms.jobs.activities.listProjectSpecific',
    GET_HAVING_COMMS: 'ms.jobs.activities.getHavingComms',
    ADD: 'ms.jobs.activities.add',
    BULK_ADD: 'ms.jobs.activities.bulkAdd',
    VALIDATE_BULK_ADD: 'ms.jobs.activities.validateBulkAdd',
    REMOVE: 'ms.jobs.activities.remove',
    UPDATE: 'ms.jobs.activities.update',
    UPDATE_STATUS: 'ms.jobs.activities.updateStatus',
    COMMUNICATION: {
      GET_COMMS: 'ms.jobs.activities.getComms',
      TRIGGER: 'ms.jobs.activity.communication.trigger',
      SESSION_LOGS: 'ms.jobs.activities.communication.sessionLogs',
      // RETRY_FAILED: 'ms.jobs.activities.communication.retryFailed',
      GET_STATS: 'ms.jobs.activities.communication.getStats',
      GET_TRANSPORT_SESSION_STATS: 'ms.jobs.activities.communication.getTransportSessionStats',
      GET_STATS_GROUP: 'ms.jobs.triggers.getTransportSessionStatsByGroup',
    },

  },
  LIBRARY: {
    GET_ACTIVITY_TEMPLATES: 'ms.jobs.library.getActivityTemplates',
    GET_ACTIVITY_TEMPLATE_BY_ID: 'ms.jobs.library.getActivityTemplateById',
  },
  CATEGORIES: {
    GET_ALL: 'ms.jobs.categories.getAll',
    ADD: 'ms.jobs.categories.add',
    REMOVE: 'ms.jobs.categories.remove',
  },
  COMMUNICATIONS: {
    CREATE: 'ms.jobs.communications.create',
    GET_ALL: 'ms.jobs.communications.getAll',
    GET_ONE: 'ms.jobs.communications.getOne',
    UPDATE: 'ms.jobs.communications.update',
    REMOVE: 'ms.jobs.communications.remove',
    TRIGGER: 'ms.jobs.communications.trigger',
    GET_OVERVIEW: 'ms.jobs.communications.getOverview',
  },
  DAILY_MONITORING: {
    ADD: 'ms.jobs.dailyMonitoring.add',
    GET_ALL: 'ms.jobs.dailyMonitoring.getAll',
    GET_Gauge_Reading: 'ms.jobs.dailyMonitoring.getGaugeReading',
    GET_Gauge_Forecast: 'ms.jobs.dailyMonitoring.getGaugeForecast',
    GET_ONE: 'ms.jobs.dailyMonitoring.getOne',
    UPDATE: 'ms.jobs.dailyMonitoring.update',
    REMOVE: 'ms.jobs.dailyMonitoring.remove',
    DELETE: 'ms.jobs.dailyMonitoring.delete',
  },
  SOURCE: {
    GET_ALL: 'ms.jobs.sources.getAll',
    GET_HEALTH: 'ms.jobs.sources.getHealth',
  },
  SOURCE_DATA: {
    GET_SERIES_BY_DATA_SOURCE: 'ms.jobs.sources-data.getSeriesByDataSource',
  },
  SETTINGS: {
    GET: 'ms.jobs.settings.get'
  },
  VERSION: {
    GET: 'ms.jobs.version.get'
  }
};

export const msTriggerActions: ProjectActionFunc = {
  ['triggers.try']: (uuid, payload, sendCommand) => {
    payload.appId = uuid || payload.appId;
    return sendCommand({ cmd: 'try.trigger' }, payload);
  },

  // **** triggers start ******//
  [MS_ACTIONS.MS_TRIGGERS.ADD]: (uuid, payload, sendCommand) => {
    payload.appId = uuid || payload.appId;

    return sendCommand({ cmd: MS_TRIGGERS_JOBS.TRIGGER.ADD }, payload);
  },

  [MS_ACTIONS.MS_TRIGGERS.REMOVE]: (uuid, payload, sendCommand) => {
    payload.appId = uuid || payload.appId;

    return sendCommand({ cmd: MS_TRIGGERS_JOBS.TRIGGER.REMOVE }, payload);
  },

  [MS_ACTIONS.MS_TRIGGERS.GET_ALL]: (uuid, payload, sendCommand) => {
    payload.appId = uuid || payload.appId;

    return sendCommand({ cmd: MS_TRIGGERS_JOBS.TRIGGER.GET_ALL }, payload);
  },

  [MS_ACTIONS.MS_TRIGGERS.GET_ONE]: (uuid, payload, sendCommand) => {
    payload.appId = uuid || payload.appId;

    return sendCommand({ cmd: MS_TRIGGERS_JOBS.TRIGGER.GET_ONE }, payload);
  },

  [MS_ACTIONS.MS_TRIGGERS.ACTIVATE]: (uuid, payload, sendCommand) => {
    payload.appId = uuid || payload.appId;

    return sendCommand({ cmd: MS_TRIGGERS_JOBS.TRIGGER.ACTIVATE }, payload);
  },

  [MS_ACTIONS.MS_TRIGGERS.UPDATE_TRANSACTION]: (uuid, payload, sendCommand) => {
    payload.appId = uuid || payload.appId;

    return sendCommand(
      { cmd: MS_TRIGGERS_JOBS.TRIGGER.UPDATE_TRANSACTION },
      payload
    );
  },

  [MS_ACTIONS.MS_TRIGGERS.GET_BY_LOCATION]: (uuid, payload, sendCommand) => {
    payload.appId = uuid || payload.appId;

    return sendCommand(
      { cmd: MS_TRIGGERS_JOBS.TRIGGER.GET_BY_LOCATION },
      payload
    );
  },

  [MS_ACTIONS.MS_TRIGGERS.UPDATE]: (uuid, payload, sendCommand) => {
    payload.appId = uuid || payload.appId;

    return sendCommand({ cmd: MS_TRIGGERS_JOBS.TRIGGER.UPDATE }, payload);
  },

  [MS_ACTIONS.MS_TRIGGERS.UPDATE]: (uuid, payload, sendCommand) => {
    payload.appId = uuid || payload.appId;

    return sendCommand({ cmd: MS_TRIGGERS_JOBS.TRIGGER.UPDATE }, payload);
  },

  // **** triggers end ******//

  // **** trigger callbacks start ******//
  [MS_ACTIONS.MS_CALLBACKS.ADD]: (uuid, payload, sendCommand) => {
    payload.appId = uuid || payload.appId;

    return sendCommand({ cmd: MS_TRIGGERS_JOBS.CALLBACKS.ADD }, payload);
  },

  [MS_ACTIONS.MS_CALLBACKS.GET_ALL]: (uuid, payload, sendCommand) => {
    payload.appId = uuid || payload.appId;

    return sendCommand({ cmd: MS_TRIGGERS_JOBS.CALLBACKS.GET_ALL }, payload);
  },

  [MS_ACTIONS.MS_CALLBACKS.GET_ONE]: (uuid, payload, sendCommand) => {
    payload.appId = uuid || payload.appId;

    return sendCommand({ cmd: MS_TRIGGERS_JOBS.CALLBACKS.GET_ONE }, payload);
  },

  [MS_ACTIONS.MS_CALLBACKS.UPDATE]: (uuid, payload, sendCommand) => {
    payload.appId = uuid || payload.appId;

    return sendCommand({ cmd: MS_TRIGGERS_JOBS.CALLBACKS.UPDATE }, payload);
  },

  [MS_ACTIONS.MS_CALLBACKS.REMOVE]: (uuid, payload, sendCommand) => {
    payload.appId = uuid || payload.appId;

    return sendCommand({ cmd: MS_TRIGGERS_JOBS.CALLBACKS.REMOVE }, payload);
  },

  [MS_ACTIONS.MS_CALLBACKS.GET_LOGS]: (uuid, payload, sendCommand) => {
    payload.appId = uuid || payload.appId;

    return sendCommand({ cmd: MS_TRIGGERS_JOBS.CALLBACKS.GET_LOGS }, payload);
  },

  [MS_ACTIONS.MS_CALLBACKS.REPLAY]: (uuid, payload, sendCommand) => {
    payload.appId = uuid || payload.appId;

    return sendCommand({ cmd: MS_TRIGGERS_JOBS.CALLBACKS.REPLAY }, payload);
  },
  // **** trigger callbacks end ******//

  // // **** phases start ******//
  [MS_ACTIONS.MS_PHASES.CREATE]: (uuid, payload, sendCommand) => {
    payload.appId = uuid || payload.appId;

    return sendCommand({ cmd: MS_TRIGGERS_JOBS.PHASES.CREATE }, payload);
  },

  [MS_ACTIONS.MS_PHASES.GET_ONE]: (uuid, payload, sendCommand) => {
    payload.appId = uuid || payload.appId;

    return sendCommand({ cmd: MS_TRIGGERS_JOBS.PHASES.GET_ONE }, payload);
  },

  [MS_ACTIONS.MS_PHASES.GET_ALL]: (uuid, payload, sendCommand) => {
    payload.appId = uuid || payload.appId;

    return sendCommand({ cmd: MS_TRIGGERS_JOBS.PHASES.GET_ALL }, payload);
  },

  [MS_ACTIONS.MS_PHASES.GET_STATS]: (uuid, payload, sendCommand) => {
    payload.appId = uuid || payload.appId;

    return sendCommand({ cmd: MS_TRIGGERS_JOBS.PHASES.GET_STATS }, payload);
  },

  [MS_ACTIONS.MS_PHASES.ADD_TRIGGERS]: (uuid, payload, sendCommand) => {
    payload.appId = uuid || payload.appId;

    return sendCommand({ cmd: MS_TRIGGERS_JOBS.PHASES.ADD_TRIGGERS }, payload);
  },

  [MS_ACTIONS.MS_PHASES.REVERT_PHASE]: (uuid, payload, sendCommand) => {
    payload.appId = uuid || payload.appId;

    return sendCommand({ cmd: MS_TRIGGERS_JOBS.PHASES.REVERT_PHASE }, payload);
  },

  [MS_ACTIONS.MS_PHASES.GET_BY_LOCATION]: (uuid, payload, sendCommand) => {
    payload.appId = uuid || payload.appId;

    return sendCommand(
      { cmd: MS_TRIGGERS_JOBS.PHASES.GET_BY_LOCATION },
      payload
    );
  },

  [MS_ACTIONS.MS_PHASES.ACTIVATE]: (uuid, payload, sendCommand) => {
    payload.appId = uuid || payload.appId;
    return sendCommand({ cmd: MS_TRIGGERS_JOBS.PHASES.ACTIVATE }, payload);
  },

  [MS_ACTIONS.MS_PHASES.CONFIGURE_THRESHOLD]: (uuid, payload, sendCommand) => {
    payload.appId = uuid || payload.appId;
    return sendCommand(
      { cmd: MS_TRIGGERS_JOBS.PHASES.CONFIGURE_THRESHOLD },
      payload
    );
  },

  [MS_ACTIONS.MS_PHASES.CONFIGURE_EXTENDED_LOGIC]: (uuid, payload, sendCommand) => {
    return sendCommand(
      { cmd: MS_TRIGGERS_JOBS.PHASES.CONFIGURE_EXTENDED_LOGIC },
      payload
    );
  },

  [MS_ACTIONS.MS_PHASES.GET_EXTENDED_LOGIC]: (uuid, payload, sendCommand) => {
    return sendCommand(
      { cmd: MS_TRIGGERS_JOBS.PHASES.GET_EXTENDED_LOGIC },
      payload
    );
  },

  [MS_ACTIONS.MS_PHASES.REMOVE_EXTENDED_LOGIC]: (uuid, payload, sendCommand) => {
    return sendCommand(
      { cmd: MS_TRIGGERS_JOBS.PHASES.REMOVE_EXTENDED_LOGIC },
      payload
    );
  },

  [MS_ACTIONS.MS_PHASES.UPDATE]: (uuid, payload, sendCommand) => {
    payload.appId = uuid || payload.appId;
    return sendCommand(
      { cmd: MS_TRIGGERS_JOBS.PHASES.UPDATE },
      payload
    );
  },

  [MS_ACTIONS.MS_PHASES.DELETE]: (uuid, payload, sendCommand) => {
    payload.appId = uuid || payload.appId;
    return sendCommand(
      { cmd: MS_TRIGGERS_JOBS.PHASES.DELETE },
      payload
    );
  },

  [MS_ACTIONS.MS_PHASES.GET_PHASE_PAYOUT_STATUS]: (uuid, payload, sendCommand) => {
    payload.appId = uuid || payload.appId;
    return sendCommand(
      { cmd: MS_TRIGGERS_JOBS.PHASES.GET_PHASE_PAYOUT_STATUS },
      payload
    );
  },
  // // **** phases end ******//

  // **** source start ******//

  [MS_ACTIONS.MS_SOURCES.GET_ALL]: (uuid, payload, sendCommand) => {
    payload.appId = uuid || payload.appId;
    return sendCommand({ cmd: MS_TRIGGERS_JOBS.SOURCE.GET_ALL }, payload);
  },

  [MS_ACTIONS.MS_SOURCES.GET_HEALTH]: (uuid, payload, sendCommand) => {
    payload.appId = uuid || payload.appId;
    return sendCommand({ cmd: MS_TRIGGERS_JOBS.SOURCE.GET_HEALTH }, payload);
  },

  // **** source start ******//

  // **** revert phase start ******//
  [MS_ACTIONS.MS_REVERT_PHASE.CREATE]: (uuid, payload, sendCommand) => {
    payload.appId = uuid || payload.appId;
    return sendCommand({ cmd: MS_TRIGGERS_JOBS.REVERT_PHASE.CREATE }, payload);
  },

  [MS_ACTIONS.MS_REVERT_PHASE.GET_ALL]: (uuid, payload, sendCommand) => {
    payload.appId = uuid || payload.appId;
    return sendCommand({ cmd: MS_TRIGGERS_JOBS.REVERT_PHASE.GET_ALL }, payload);
  },

  [MS_ACTIONS.MS_REVERT_PHASE.GET_ONE]: (uuid, payload, sendCommand) => {
    payload.appId = uuid || payload.appId;
    return sendCommand({ cmd: MS_TRIGGERS_JOBS.REVERT_PHASE.GET_ONE }, payload);
  },
  // **** revert phase end ******//

  // **** river stations start ******//

  [MS_ACTIONS.MS_RIVER_STATIONS.GET_DHM]: (uuid, payload, sendCommand) => {
    payload.appId = uuid || payload.appId;

    return sendCommand(
      { cmd: MS_TRIGGERS_JOBS.RIVER_STATIONS.GET_DHM },
      payload
    );
  },

  [MS_ACTIONS.MS_WATER_LEVELS.GET_DHM]: (uuid, payload, sendCommand) => {
    payload.appId = uuid || payload.appId;

    return sendCommand({ cmd: MS_TRIGGERS_JOBS.WATER_LEVELS.GET_DHM }, payload);
  },

  [MS_ACTIONS.MS_WATER_LEVELS.GET_DHM_SINGLE_SERIES]: (uuid, payload, sendCommand) => {
    payload.appId = uuid || payload.appId;

    return sendCommand({ cmd: MS_TRIGGERS_JOBS.WATER_LEVELS.GET_DHM_SINGLE_SERIES }, payload);
  },

  [MS_ACTIONS.MS_PROB_FLOOD.GET_ALL_GLOFAS]: (uuid, payload, sendCommand) => {
    payload.appId = uuid || payload.appId;

    return sendCommand(
      { cmd: MS_TRIGGERS_JOBS.PROB_FLOOD.GET_ALL_GLOFAS },
      payload
    );
  },

  [MS_ACTIONS.MS_PROB_FLOOD.GET_ONE_GLOFAS]: (uuid, payload, sendCommand) => {
    payload.appId = uuid || payload.appId;

    return sendCommand(
      { cmd: MS_TRIGGERS_JOBS.PROB_FLOOD.GET_ONE_GLOFAS },
      payload
    );
  },

  [MS_ACTIONS.MS_WATER_LEVELS.GET_GFH]: (uuid, payload, sendCommand) => {
    payload.appId = uuid || payload.appId;

    return sendCommand({ cmd: MS_TRIGGERS_JOBS.WATER_LEVELS.GET_GFH }, payload);
  },

  [MS_ACTIONS.MS_RAINFALL_LEVELS.GET_DHM]: (uuid, payload, sendCommand) => {
    payload.appId = uuid || payload.appId;

    return sendCommand(
      { cmd: MS_TRIGGERS_JOBS.RAINFALL_LEVELS.GET_DHM },
      payload
    );
  },

  [MS_ACTIONS.MS_SYNC_FORECAST_DATA]: (uuid, payload, sendCommand) => {
    payload.appId = uuid || payload.appId;

    return sendCommand(
      { cmd: MS_TRIGGERS_JOBS.SYNC_FORECAST_DATA },
      payload
    );
  },

  [MS_ACTIONS.MS_RAINFALL_LEVELS.GET_GLOFAS]: (uuid, payload, sendCommand) => {
    payload.appId = uuid || payload.appId;

    return sendCommand(
      { cmd: MS_TRIGGERS_JOBS.RAINFALL_LEVELS.GET_GLOFAS },
      payload
    );
  },

  [MS_ACTIONS.MS_RAINFALL_LEVELS.GET_DHM]: (uuid, payload, sendCommand) => {
    payload.appId = uuid || payload.appId;

    return sendCommand(
      { cmd: MS_TRIGGERS_JOBS.RAINFALL_LEVELS.GET_DHM },
      payload
    );
  },

  [MS_ACTIONS.MS_RAINFALL_LEVELS.GET_GLOFAS]: (uuid, payload, sendCommand) => {
    payload.appId = uuid || payload.appId;

    return sendCommand(
      { cmd: MS_TRIGGERS_JOBS.RAINFALL_LEVELS.GET_GLOFAS },
      payload
    );
  },

  [MS_ACTIONS.MS_TEMPERATURE.GET_DHM]: (uuid, payload, sendCommand) => {
    payload.appId = uuid || payload.appId;

    return sendCommand(
      { cmd: MS_TRIGGERS_JOBS.TEMPERATURE.GET_DHM },
      payload
    );
  },

  [MS_ACTIONS.MS_TEMPERATURE.GET_DHM_SINGLE_SERIES]: (uuid, payload, sendCommand) => {
    payload.appId = uuid || payload.appId;

    return sendCommand(
      { cmd: MS_TRIGGERS_JOBS.TEMPERATURE.GET_DHM_SINGLE_SERIES },
      payload
    );
  },

  [MS_ACTIONS.MS_HUMIDITY.GET_DHM]: (uuid, payload, sendCommand) => {
    payload.appId = uuid || payload.appId;

    return sendCommand(
      { cmd: MS_TRIGGERS_JOBS.HUMIDITY.GET_DHM },
      payload
    );
  },

  [MS_ACTIONS.MS_HUMIDITY.GET_DHM_SINGLE_SERIES]: (uuid, payload, sendCommand) => {
    payload.appId = uuid || payload.appId;

    return sendCommand(
      { cmd: MS_TRIGGERS_JOBS.HUMIDITY.GET_DHM_SINGLE_SERIES },
      payload
    );
  },

  // **** river stations end ******//

  // **** activities start ******//
  [MS_ACTIONS.MS_ACTIVITIES.COMMUNICATION.SESSION_LOGS]: (
    uuid,
    payload,
    sendCommand
  ) => {
    payload.appId = uuid || payload.appId;

    return sendCommand(
      { cmd: MS_TRIGGERS_JOBS.ACTIVITIES.COMMUNICATION.SESSION_LOGS },
      payload
    );
  },

  // [MS_ACTIONS.MS_ACTIVITIES.COMMUNICATION.RETRY_FAILED]: (uuid, payload, sendCommand) =>
  //   sendCommand({ cmd: MS_TRIGGERS_JOBS.ACTIVITIES.COMMUNICATION.RETRY_FAILED}, payload),

  // [MS_ACTIONS.MS_ACTIVITIES.COMMUNICATION.TRIGGER]: (uuid, payload, sendCommand) =>
  //   sendCommand({ cmd: MS_TRIGGERS_JOBS.ACTIVITIES.COMMUNICATION.TRIGGER}, payload),

  [MS_ACTIONS.MS_ACTIVITIES.ADD]: (uuid, payload, sendCommand) => {
    payload.appId = uuid || payload.appId;

    return sendCommand({ cmd: MS_TRIGGERS_JOBS.ACTIVITIES.ADD }, payload);
  },

  [MS_ACTIONS.MS_ACTIVITIES.BULK_ADD]: (uuid, payload, sendCommand) => {
    payload.appId = uuid || payload.appId;

    return sendCommand({ cmd: MS_TRIGGERS_JOBS.ACTIVITIES.BULK_ADD }, payload);
  },

  [MS_ACTIONS.MS_ACTIVITIES.VALIDATE_BULK_ADD]: (uuid, payload, sendCommand) => {
    payload.appId = uuid || payload.appId;

    return sendCommand({ cmd: MS_TRIGGERS_JOBS.ACTIVITIES.VALIDATE_BULK_ADD }, payload);
  },

  [MS_ACTIONS.MS_ACTIVITIES.REMOVE]: (uuid, payload, sendCommand) => {
    payload.appId = uuid || payload.appId;

    return sendCommand({ cmd: MS_TRIGGERS_JOBS.ACTIVITIES.REMOVE }, payload);
  },

  [MS_ACTIONS.MS_ACTIVITIES.GET_ALL]: (uuid, payload, sendCommand) => {
    payload.appId = uuid || payload.appId;

    return sendCommand({ cmd: MS_TRIGGERS_JOBS.ACTIVITIES.GET_ALL }, payload);
  },

  [MS_ACTIONS.MS_ACTIVITIES.LIST_PROJECT_SPECIFIC]: (
    uuid,
    payload,
    sendCommand
  ) => {
    payload.appId = uuid || payload.appId;

    return sendCommand(
      { cmd: MS_TRIGGERS_JOBS.ACTIVITIES.LIST_PROJECT_SPECIFIC },
      payload
    );
  },

  [MS_ACTIONS.MS_ACTIVITIES.GET_HAVING_COMMS]: (uuid, payload, sendCommand) => {
    payload.appId = uuid || payload.appId;

    return sendCommand(
      { cmd: MS_TRIGGERS_JOBS.ACTIVITIES.GET_HAVING_COMMS },
      payload
    );
  },

  [MS_ACTIONS.MS_ACTIVITIES.GET_ONE]: (uuid, payload, sendCommand) => {
    payload.appId = uuid || payload.appId;

    return sendCommand({ cmd: MS_TRIGGERS_JOBS.ACTIVITIES.GET_ONE }, payload);
  },

  [MS_ACTIONS.MS_LIBRARY.GET_ACTIVITY_TEMPLATE_BY_ID]: (uuid, payload, sendCommand) => {
    payload.appId = uuid || payload.appId;

    return sendCommand({ cmd: MS_TRIGGERS_JOBS.LIBRARY.GET_ACTIVITY_TEMPLATE_BY_ID }, payload);
  },

  [MS_ACTIONS.MS_LIBRARY.GET_ACTIVITY_TEMPLATES]: (uuid, payload, sendCommand) => {
    payload.appId = uuid || payload.appId;

    return sendCommand({ cmd: MS_TRIGGERS_JOBS.LIBRARY.GET_ACTIVITY_TEMPLATES }, payload);
  },

  [MS_ACTIONS.MS_ACTIVITIES.UPDATE_STATUS]: (uuid, payload, sendCommand) => {
    payload.appId = uuid || payload.appId;

    return sendCommand(
      { cmd: MS_TRIGGERS_JOBS.ACTIVITIES.UPDATE_STATUS },
      payload
    );
  },

  [MS_ACTIONS.MS_ACTIVITIES.UPDATE]: (uuid, payload, sendCommand) => {
    payload.appId = uuid || payload.appId;

    return sendCommand({ cmd: MS_TRIGGERS_JOBS.ACTIVITIES.UPDATE }, payload);
  },

  [MS_ACTIONS.MS_ACTIVITIES.COMMUNICATION.GET_TRANSPORT_SESSION_STATS]: (
    uuid,
    payload,
    sendCommand
  ) => {
    payload.appId = uuid || payload.appId;

    return sendCommand(
      { cmd: MS_TRIGGERS_JOBS.ACTIVITIES.COMMUNICATION.GET_TRANSPORT_SESSION_STATS },
      payload
    );
  },

  [MS_ACTIONS.MS_ACTIVITIES.COMMUNICATION.GET_STATS]: (
    uuid,
    payload,
    sendCommand
  ) => {
    payload.appId = uuid || payload.appId;

    return sendCommand(
      { cmd: MS_TRIGGERS_JOBS.ACTIVITIES.COMMUNICATION.GET_STATS },
      payload
    );
  },

  [MS_ACTIONS.MS_ACTIVITIES.COMMUNICATION.TRIGGER]: (
    uuid,
    payload,
    sendCommand
  ) => {
    payload.appId = uuid || payload.appId;

    return sendCommand(
      { cmd: MS_TRIGGERS_JOBS.ACTIVITIES.COMMUNICATION.TRIGGER },
      payload
    );
  },

  [MS_ACTIONS.MS_ACTIVITIES.COMMUNICATION.GET_COMMS]: (
    uuid,
    payload,
    sendCommand
  ) => {
    payload.appId = uuid || payload.appId;

    return sendCommand(
      { cmd: MS_TRIGGERS_JOBS.ACTIVITIES.COMMUNICATION.GET_COMMS },
      payload
    );
  },
  // **** activities end ******//

  // **** activity categories start ******//
  [MS_ACTIONS.MS_CATEGORIES.GET_ALL]: (uuid, payload, sendCommand) => {
    payload.appId = uuid || payload.appId;

    return sendCommand({ cmd: MS_TRIGGERS_JOBS.CATEGORIES.GET_ALL }, payload);
  },

  [MS_ACTIONS.MS_CATEGORIES.ADD]: (uuid, payload, sendCommand) => {
    payload.appId = uuid || payload.appId;

    return sendCommand({ cmd: MS_TRIGGERS_JOBS.CATEGORIES.ADD }, payload);
  },

  [MS_ACTIONS.MS_CATEGORIES.REMOVE]: (uuid, payload, sendCommand) => {
    payload.appId = uuid || payload.appId;

    return sendCommand({ cmd: MS_TRIGGERS_JOBS.CATEGORIES.REMOVE }, payload);
  },
  // **** activity categories end ******//

  // **** communications start ******//
  [MS_ACTIONS.MS_COMMUNICATIONS.CREATE]: (uuid, payload, sendCommand) =>
    sendCommand({ cmd: MS_TRIGGERS_JOBS.COMMUNICATIONS.CREATE }, payload),

  [MS_ACTIONS.MS_COMMUNICATIONS.GET_ALL]: (uuid, payload, sendCommand) =>
    sendCommand({ cmd: MS_TRIGGERS_JOBS.COMMUNICATIONS.GET_ALL }, payload),

  [MS_ACTIONS.MS_COMMUNICATIONS.GET_ONE]: (uuid, payload, sendCommand) =>
    sendCommand({ cmd: MS_TRIGGERS_JOBS.COMMUNICATIONS.GET_ONE }, payload),

  [MS_ACTIONS.MS_COMMUNICATIONS.UPDATE]: (uuid, payload, sendCommand) =>
    sendCommand({ cmd: MS_TRIGGERS_JOBS.COMMUNICATIONS.UPDATE }, payload),

  [MS_ACTIONS.MS_COMMUNICATIONS.REMOVE]: (uuid, payload, sendCommand) =>
    sendCommand({ cmd: MS_TRIGGERS_JOBS.COMMUNICATIONS.REMOVE }, payload),

  [MS_ACTIONS.MS_COMMUNICATIONS.TRIGGER]: (uuid, payload, sendCommand) => {
    payload.appId = uuid || payload.appId;

    return sendCommand(
      { cmd: MS_TRIGGERS_JOBS.COMMUNICATIONS.TRIGGER },
      payload
    );
  },

  [MS_ACTIONS.MS_COMMUNICATIONS.GET_OVERVIEW]: (uuid, payload, sendCommand) => {
    payload.appId = uuid || payload.appId;

    return sendCommand(
      { cmd: MS_TRIGGERS_JOBS.COMMUNICATIONS.GET_OVERVIEW },
      payload
    );
  },
  // **** communications end ******//

  // **** daily monitoring start ****//
  [MS_ACTIONS.MS_DAILY_MONITORING.ADD]: (uuid, payload, sendCommand) => {
    payload.appId = uuid || payload.appId;
    return sendCommand({ cmd: MS_TRIGGERS_JOBS.DAILY_MONITORING.ADD }, payload);
  },

  [MS_ACTIONS.MS_DAILY_MONITORING.GET_ALL]: (uuid, payload, sendCommand) => {
    payload.appId = uuid || payload.appId;

    return sendCommand(
      { cmd: MS_TRIGGERS_JOBS.DAILY_MONITORING.GET_ALL },
      payload
    );
  },

  [MS_ACTIONS.MS_DAILY_MONITORING.GET_ONE]: (uuid, payload, sendCommand) => {
    payload.appId = uuid || payload.appId;

    return sendCommand(
      { cmd: MS_TRIGGERS_JOBS.DAILY_MONITORING.GET_ONE },
      payload
    );
  },

  [MS_ACTIONS.MS_DAILY_MONITORING.GET_Gauge_Reading]: (
    uuid,
    payload,
    sendCommand
  ) => {
    payload.appId = uuid || payload.appId;

    return sendCommand(
      { cmd: MS_TRIGGERS_JOBS.DAILY_MONITORING.GET_Gauge_Reading },
      payload
    );
  },

  [MS_ACTIONS.MS_DAILY_MONITORING.GET_Gauge_Forecast]: (
    uuid,
    payload,
    sendCommand
  ) => {
    payload.appId = uuid || payload.appId;

    return sendCommand(
      { cmd: MS_TRIGGERS_JOBS.DAILY_MONITORING.GET_Gauge_Forecast },
      payload
    );
  },

  [MS_ACTIONS.MS_DAILY_MONITORING.UPDATE]: (uuid, payload, sendCommand) => {
    payload.appId = uuid || payload.appId;

    return sendCommand(
      { cmd: MS_TRIGGERS_JOBS.DAILY_MONITORING.UPDATE },
      payload
    );
  },

  [MS_ACTIONS.MS_DAILY_MONITORING.REMOVE]: (uuid, payload, sendCommand) => {
    payload.appId = uuid || payload.appId;

    return sendCommand(
      { cmd: MS_TRIGGERS_JOBS.DAILY_MONITORING.REMOVE },
      payload
    );
  },

  [MS_ACTIONS.MS_DAILY_MONITORING.DELETE]: (uuid, payload, sendCommand) => {
    payload.appId = uuid || payload.appId;

    return sendCommand(
      { cmd: MS_TRIGGERS_JOBS.DAILY_MONITORING.DELETE },
      payload
    );
  },
  // **** daily monitoring end ****//

  // ****group stats by benef and stakeholders ****//
  [MS_ACTIONS.MS_ACTIVITIES.COMMUNICATION.GET_GROUP_STATS]: (
    uuid,
    payload,
    sendCommand
  ) => {
    payload.appId = uuid || payload.appId;
    return sendCommand(
      { cmd: MS_TRIGGERS_JOBS.ACTIVITIES.COMMUNICATION.GET_STATS_GROUP },
      payload
    );
  },

  // **** settings start ****//
  [MS_ACTIONS.MS_SETTINGS.GET]: (uuid, payload, sendCommand) => {
    payload.appId = uuid || payload.appId;

    return sendCommand({ cmd: MS_TRIGGERS_JOBS.SETTINGS.GET }, payload);
  },
  // **** version — from package.json via readFile ****//
  [MS_ACTIONS.MS_VERSION.GET]: (uuid, payload, sendCommand) => {
    payload = payload || {};
    payload.appId = uuid || payload.appId;
    return sendCommand({ cmd: MS_TRIGGERS_JOBS.VERSION.GET }, payload);
  },
  // **** settings end ****//https://api-aa-dev.rahat.io


  [MS_ACTIONS.MS_SOURCES_DATA.GET_SERIES_BY_DATA_SOURCE]: (uuid, payload, sendCommand) => {
    payload.appId = uuid || payload.appId;

    return sendCommand({ cmd: MS_TRIGGERS_JOBS.SOURCE_DATA.GET_SERIES_BY_DATA_SOURCE }, payload);
  },
};
