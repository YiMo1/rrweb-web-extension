import { openDB } from 'idb'

import type { EventData, Session } from '../types'
import type { eventWithTime } from '@rrweb/types'

const EVENT_STORE_NAME = 'events'
const EVENT_STORE_VERSION = 1

export async function getEventStore() {
  return openDB<EventData>(EVENT_STORE_NAME, EVENT_STORE_VERSION, {
    upgrade(db) {
      db.createObjectStore(EVENT_STORE_NAME, {
        keyPath: 'id',
        autoIncrement: false,
      })
    },
  })
}

export async function getEvents(id: string) {
  const db = await getEventStore()
  const data = (await db.get(EVENT_STORE_NAME, id)) as EventData
  return data.events
}

const SESSION_STORE_NAME = 'sessions'
const SESSION_STORE_VERSION = 1
export async function getSessionStore() {
  return openDB<Session>(SESSION_STORE_NAME, SESSION_STORE_VERSION, {
    upgrade(db) {
      // Create a store of objects
      db.createObjectStore(SESSION_STORE_NAME, {
        // The 'id' property of the object will be the key.
        keyPath: 'id',
        // If it isn't explicitly set, create a value by auto incrementing.
        autoIncrement: false,
      })
    },
  })
}

export async function addSession(session: Session, events: eventWithTime[]) {
  const eventStore = await getEventStore()
  await eventStore.put(EVENT_STORE_NAME, { id: session.id, events })
  const store = await getSessionStore()
  await store.add(SESSION_STORE_NAME, session)
}

export async function updateSession(
  session: Session,
  events?: eventWithTime[],
) {
  const eventStore = await getEventStore()
  if (events) {
    await eventStore.put(EVENT_STORE_NAME, { id: session.id, events })
  }
  const store = await getSessionStore()
  await store.put(SESSION_STORE_NAME, session)
}

export async function getSession(id: string) {
  const store = await getSessionStore()
  return store.get(SESSION_STORE_NAME, id) as Promise<Session>
}

export async function getAllSessions() {
  const store = await getSessionStore()
  const sessions = (await store.getAll(SESSION_STORE_NAME)) as Session[]
  return sessions.sort((a, b) => b.createTimestamp - a.createTimestamp)
}

export async function deleteSession(id: string) {
  const eventStore = await getEventStore()
  const sessionStore = await getSessionStore()
  await Promise.all([
    eventStore.delete(EVENT_STORE_NAME, id),
    sessionStore.delete(SESSION_STORE_NAME, id),
  ])
}

export async function deleteSessions(ids: string[]) {
  const eventStore = await getEventStore()
  const sessionStore = await getSessionStore()
  const eventTransition = eventStore.transaction(EVENT_STORE_NAME, 'readwrite')
  const sessionTransition = sessionStore.transaction(
    SESSION_STORE_NAME,
    'readwrite',
  )
  const promises = []
  for (const id of ids) {
    promises.push(eventTransition.store.delete(id))
    promises.push(sessionTransition.store.delete(id))
  }
  await Promise.all(promises).then(() => {
    return Promise.all([eventTransition.done, sessionTransition.done])
  })
}

export async function downloadSessions(ids: string[]) {
  for (const sessionId of ids) {
    const events = await getEvents(sessionId)
    const session = await getSession(sessionId)
    const blob = new Blob([JSON.stringify({ session, events }, null, 2)], {
      type: 'application/json',
    })

    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${session.name}.json`
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    URL.revokeObjectURL(url)
  }
}
