import { CONNECT_NAME, EXTENSION_NAME } from '~/utils/index.ts'

import type { MessageData } from '~/types/index.ts'

function main() {
  const port = browser.runtime.connect({ name: CONNECT_NAME.CONTENT })

  port.onMessage.addListener((msg) => {
    if (!msg || msg.source !== EXTENSION_NAME) return
    const message = msg as MessageData
    switch (message.type) {
      case 'start-record':
      case 'stop-record':
        window.postMessage(message)
        break
    }
  })

  window.addEventListener('message', (event: MessageEvent<MessageData>) => {
    if (event.source !== window) return
    if (!event.data || event.data.source !== EXTENSION_NAME) return
    switch (event.data.type) {
      case 'record-started':
      case 'record-stopped':
      case 'script-ready':
        port.postMessage(event.data)
        break
    }
  })
}

export default defineContentScript({
  matches: ['<all_urls>'],
  main,
})
