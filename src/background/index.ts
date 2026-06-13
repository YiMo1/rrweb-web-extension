import { CONNECT_NAME, STORAGE_KEY } from '../utils/index.ts'

import type { ConnectName } from '../types/index.ts'

interface PortInfo { tab: number, name: ConnectName, port: chrome.runtime.Port }
const ports: Record<number, Record<ConnectName, chrome.runtime.Port | null>> = {}

function initPort(portInfo: PortInfo) {
  const { name, port, tab } = portInfo
  ports[tab] ??= {
    [CONNECT_NAME.CONTENT]: null,
    [CONNECT_NAME.POPUP]: null,
  }
  ports[tab][name] = port
  port.onDisconnect.addListener(() => {
    if (name === CONNECT_NAME.CONTENT) {
      chrome.storage.local.remove(`${STORAGE_KEY.RECORD_STATUS}_${tab}`)
    }
    ports[tab][name] = null
  })
  port.onMessage.addListener((msg) => {
    Object.entries(ports[tab]).forEach(([name, port]) => {
      if (portInfo.name !== name) {
        port?.postMessage(msg)
      }
    })
  })
}

chrome.runtime.onConnect.addListener((port) => {
  if (CONNECT_NAME.CONTENT === port.name) {
    initPort({ tab: port.sender!.tab!.id!, name: CONNECT_NAME.CONTENT, port })
  }
  else if (port.name.includes(CONNECT_NAME.POPUP)) {
    const tab = port.name.replace(CONNECT_NAME.POPUP, '')
    initPort({ tab: Number(tab), name: CONNECT_NAME.POPUP, port })
  }
})
