import { record } from '@rrweb/record'
import Queue from 'yocto-queue'

import { EXTENSION_NAME, MESSAGE_TYPE } from '~/utils/constant.ts'

import type { eventWithTime, listenerHandler } from '@rrweb/types'
import type { MessageData } from '~/types/index.ts'

function main() {
  let stopFn: listenerHandler | undefined
  const queue = new Queue<eventWithTime>()

  function startRecord() {
    queue.clear()
    stopFn = record({
      emit: event => queue.enqueue(event),
      recordCanvas: true,
      sampling: {
        canvas: 10,
        mousemove: 20,
        mouseInteraction: {
          Focus: false,
          Blur: false,
          TouchStart: false,
          TouchEnd: false,
          TouchCancel: false,
        },
      },
      userTriggeredOnInput: true,
    })
    postMessage({ source: EXTENSION_NAME, type: MESSAGE_TYPE.RECORD_STARTED, payload: null })
  }

  function stopRecord() {
    stopFn?.()
    postMessage({ source: EXTENSION_NAME, type: MESSAGE_TYPE.RECORD_STOPPED, payload: [...queue] })
    queue.clear()
  }

  function postMessage(message: MessageData) {
    window.postMessage(message)
  }

  window.addEventListener('message', (event: MessageEvent<MessageData>) => {
    if (event.source !== window) return
    if (!event.data || event.data.source !== EXTENSION_NAME) return

    switch (event.data.type) {
      case MESSAGE_TYPE.START_RECORD:
        startRecord()
        break
      case MESSAGE_TYPE.STOP_RECORD:
        stopRecord()
        break
    }
  })
  postMessage({ source: EXTENSION_NAME, type: MESSAGE_TYPE.SCRIPT_READY, payload: null })
}

export default defineUnlistedScript({
  main,
})
