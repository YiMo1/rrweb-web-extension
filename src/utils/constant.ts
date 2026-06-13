export const EXTENSION_NAME = 'rrweb-extension'
export const CONNECT_NAME = {
  CONTENT: `${EXTENSION_NAME}:content`,
  POPUP: `${EXTENSION_NAME}:popup`,
} as const
export const MESSAGE_TYPE = {
  START_RECORD: 'start-record',
  STOP_RECORD: 'stop-record',
  RECORD_STARTED: 'record-started',
  RECORD_STOPPED: 'record-stopped',
  SCRIPT_READY: 'script-ready',
} as const
export const STORAGE_KEY = {
  RECORD_STATUS: 'record_status',
} as const
