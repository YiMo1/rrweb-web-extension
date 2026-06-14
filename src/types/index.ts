import type { CONNECT_NAME, EXTENSION_NAME, MESSAGE_TYPE } from '../utils'
import type { eventWithTime } from '@rrweb/types'

export interface Session {
  id: string
  name: string
  tags: string[]
  note: string
  createTimestamp: number
  modifyTimestamp: number
};
export type RecordStatus = 'recording' | 'idle' | 'prepare'
export interface EventData {
  id: string
  events: eventWithTime[]
}
export type MessageAction = {
  [K in MessageType]: {
    type: K
    payload: {
      [MESSAGE_TYPE.START_RECORD]: null
      [MESSAGE_TYPE.STOP_RECORD]: null
      [MESSAGE_TYPE.RECORD_STARTED]: null
      [MESSAGE_TYPE.RECORD_STOPPED]: eventWithTime[]
      [MESSAGE_TYPE.SCRIPT_READY]: null
    }[K]
  }
}[MessageType]
export type MessageType = typeof MESSAGE_TYPE[keyof typeof MESSAGE_TYPE]
export type MessageData = { source: typeof EXTENSION_NAME } & MessageAction
export type ConnectName = typeof CONNECT_NAME[keyof typeof CONNECT_NAME]
