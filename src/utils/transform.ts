import { EventType, IncrementalSource, MouseInteractions, NodeType } from '@rrweb/types'
import { isEqual, isNull, isString, mapValues, pick } from 'es-toolkit'

import type {
  eventWithTime,
  mouseInteractionData,
  serializedNodeWithId,
} from '@rrweb/types'

type Button = 'left' | 'right' | 'middle'

interface BaseAction {
  type: string
  timestamp: number
}

interface NavigateAction extends BaseAction {
  type: 'navigate'
  href: string
}

interface ViewportAction extends BaseAction {
  type: 'viewport'
  width: number
  height: number
}

interface FillAction extends BaseAction {
  type: 'fill'
  locator: string
  text: string
}

interface ClickAction extends BaseAction {
  type: 'click'
  button: Button
  clickCount: number
  clientX: number
  clientY: number
  locator: string
}

interface DragAction extends BaseAction {
  type: 'drag'
  button: Button
  source: {
    locator: string
    clientX: number
    clientY: number
  }
  target: {
    locator: string
    clientX: number
    clientY: number
  }
  detail: number
  steps: number
}

type Action
  = | ViewportAction
    | ClickAction
    | DragAction
    | NavigateAction
    | FillAction

interface Element {
  id: number
  attributes: Record<string, string>
  parent: Element | null
  tagName: string
  children: Element[]
}

function isReactUseId(id: string): boolean {
  // React v18
  const reg1 = /:(?:R|r)[a-z0-9]*(?:H\d*)?:/
  // React v19.1.0 https://github.com/react/react/pull/32001
  const reg2 = /\u00AB(?:R|r)[a-z0-9]*(?:H\d*)?\u00BB/
  // React v19.2.0 https://github.com/react/react/pull/33422
  const reg3 = /_(?:R|r)_[a-z0-9]*(?:H\d*)?_/
  return reg1.test(id) || reg2.test(id) || reg3.test(id)
}

function isValidId(id: unknown): boolean {
  return isString(id) && !isReactUseId(id)
}

export function extractAction(events: eventWithTime[]): Action[] {
  const actions: Action[] = []
  const elementMap = new Map<number, Element>()
  let pos = 0
  let lastViewportAction: ViewportAction | null = null
  const mouseState = { down: null as mouseInteractionData | null, up: null as mouseInteractionData | null, moveSteps: -1 }

  function collectElement(node: serializedNodeWithId, parent: Element | null, nextId: number | null) {
    if (node.type === NodeType.Element) {
      const element: Element = {
        id: node.id,
        parent,
        children: [],
        tagName: node.tagName,
        attributes: mapValues(node.attributes, String),
      }
      elementMap.set(node.id, element)
      if (parent) {
        const index = parent.children.findIndex(item => item.id === nextId)
        if (index === -1) {
          parent.children.push(element)
        }
        else {
          parent.children.splice(index, 0, element)
        }
      }
    }

    if ('childNodes' in node) {
      for (const childNode of node.childNodes) {
        collectElement(childNode, elementMap.get(node.id) || null, null)
      }
    }
  }

  function releaseElement(elementId: number) {
    const element = elementMap.get(elementId)
    if (element) {
      [...element.children].forEach(child => releaseElement(child.id))
      element.parent?.children.splice(element.parent.children.indexOf(element), 1)
      elementMap.delete(elementId)
    }
  }

  function getNthOfType(element: Element): number {
    if (!element.parent) return 0
    const siblings = element.parent.children.filter(sibling => sibling.tagName === element.tagName)
    if (siblings.length === 1) return 0
    return siblings.indexOf(element) + 1
  }

  function getLocator(elementId: number): string {
    const element = elementMap.get(elementId) || null
    const locatorParts: string[] = []
    let currentElement: Element | null = element
    while (currentElement) {
      const testIdAttribute = 'data-j'
      if (testIdAttribute in currentElement.attributes) {
        locatorParts.unshift(`[${testIdAttribute}=\\"${currentElement.attributes[testIdAttribute]}\\"]`)
        break
      }

      if (isValidId(currentElement.attributes.id)) {
        locatorParts.unshift(`#${currentElement.attributes.id}`)
        break
      }

      const tagName = currentElement.tagName.toLowerCase()
      const nthOfType = getNthOfType(currentElement)
      locatorParts.unshift(nthOfType === 0 ? tagName : `${tagName}:nth-of-type(${nthOfType})`)
      currentElement = currentElement.parent
    }
    return locatorParts.join('>')
  }

  function resetMouseState() {
    mouseState.down = null
    mouseState.up = null
    mouseState.moveSteps = -1
  }

  function isSamePosition() {
    if (!mouseState.down || !mouseState.up) return false
    return isEqual(
      mapValues(pick(mouseState.down, ['x', 'y']), v => v?.toFixed(0)),
      mapValues(pick(mouseState.up, ['x', 'y']), v => v?.toFixed(0)),
    )
  }

  while (pos < events.length) {
    const event = events[pos]
    switch (event.type) {
      case EventType.Meta:
        lastViewportAction = { type: 'viewport', width: event.data.width, height: event.data.height, timestamp: event.timestamp }
        actions.push(lastViewportAction)
        actions.push({ type: 'navigate', href: event.data.href, timestamp: event.timestamp })
        break
      case EventType.FullSnapshot:
        collectElement(event.data.node, null, null)
        break
      case EventType.IncrementalSnapshot:
        switch (event.data.source) {
          case IncrementalSource.MouseMove:
            if (mouseState.down) mouseState.moveSteps += event.data.positions.length
            break
          case IncrementalSource.MouseInteraction:
            switch (event.data.type) {
              case MouseInteractions.MouseUp:
                mouseState.up = event.data
                break
              case MouseInteractions.MouseDown:
                mouseState.down = event.data
                mouseState.up = null
                mouseState.moveSteps = 1
                break
              case MouseInteractions.Click:
                if (isSamePosition()) {
                  const { data: { x, y, id }, timestamp } = event
                  actions.push({ type: 'click', button: 'left', clickCount: 1, timestamp, clientX: x!, clientY: y!, locator: getLocator(id) })
                }
                else if (mouseState.down && mouseState.up) {
                  const { down, moveSteps, up } = mouseState
                  actions.push({
                    type: 'drag',
                    button: 'left',
                    detail: 1,
                    steps: moveSteps,
                    timestamp: event.timestamp,
                    source: { clientX: down.x!, clientY: down.y!, locator: getLocator(down.id) },
                    target: { clientX: up.x!, clientY: up.y!, locator: getLocator(up.id) },
                  })
                }
                resetMouseState()
                break
              case MouseInteractions.ContextMenu:
                if (isSamePosition()) {
                  const { data: { x, y, id }, timestamp } = event
                  actions.push({ type: 'click', button: 'right', clickCount: 1, timestamp, clientX: x!, clientY: y!, locator: getLocator(id) })
                }
                else if (mouseState.down && mouseState.up) {
                  const { down, moveSteps, up } = mouseState
                  actions.push({
                    type: 'drag',
                    button: 'right',
                    detail: 1,
                    steps: moveSteps,
                    timestamp: event.timestamp,
                    source: { clientX: down.x!, clientY: down.y!, locator: getLocator(down.id) },
                    target: { clientX: up.x!, clientY: up.y!, locator: getLocator(up.id) },
                  })
                }
                resetMouseState()
                break
              case MouseInteractions.DblClick:
                if (actions[actions.length - 1]?.type === 'click') {
                  actions.pop()
                  ;(actions[actions.length - 1] as ClickAction).clickCount = 2
                }
                else if (actions[actions.length - 1]?.type === 'drag') {
                  (actions[actions.length - 1] as DragAction).detail = 2
                }
            }
            break
          case IncrementalSource.ViewportResize: {
            const action: ViewportAction = { type: 'viewport', width: event.data.width, height: event.data.height, timestamp: event.timestamp }
            if (!lastViewportAction || lastViewportAction.width !== event.data.width || lastViewportAction.height !== event.data.height) {
              actions.push(action)
            }
            break
          }
          case IncrementalSource.Input:
            if (event.data.userTriggered) {
              actions.push({ type: 'fill', locator: getLocator(event.data.id), text: event.data.text, timestamp: event.timestamp })
            }
            break
          case IncrementalSource.Mutation:
            event.data.adds.forEach(item => collectElement(item.node, elementMap.get(item.parentId) || null, item.nextId))
            event.data.removes.forEach(item => releaseElement(item.id))
            event.data.attributes.forEach((item) => {
              const element = elementMap.get(item.id)
              if (element) {
                Object.entries(item.attributes).forEach(([key, value]) => {
                  if (isString(value)) {
                    element.attributes[key] = value
                  }
                  else if (isNull(value)) {
                    delete element.attributes[key]
                  }
                  else {
                    element.attributes[key] = Object.entries(value).map(([k, v]) => `${k}:${v}`).join(';')
                  }
                })
              }
            })
            break
        }
        break
    }
    pos++
  }
  return actions
}

export function transformAction(actions: Action[]): string {
  const lines: string[] = [
    `import { test } from "@playwright/test";`,
    '',
    `test("rrweb replay test", async ({ page }) => {`,
  ]
  actions.forEach((action) => {
    switch (action.type) {
      case 'viewport':
        lines.push(`  await page.setViewportSize({ width: ${action.width}, height: ${action.height} });`)
        break
      case 'drag':
        lines.push(`  await page.locator("${action.source.locator}").waitFor();`)
        lines.push(`  await page.mouse.move(${action.source.clientX}, ${action.source.clientY});`)
        lines.push(`  await page.mouse.down({ button: "${action.button}", clickCount: ${action.detail} });`)
        if (action.target.locator !== action.source.locator) {
          lines.push(`  await page.locator("${action.target.locator}").waitFor();`)
        }
        lines.push(`  await page.mouse.move(${action.target.clientX}, ${action.target.clientY}, { steps: ${action.steps} });`)
        lines.push(`  await page.mouse.up({ button: "${action.button}", clickCount: ${action.detail} });`)
        break
      case 'fill':
        lines.push(`  await page.locator("${action.locator}").fill('${action.text}');`)
        break
      case 'navigate':
        lines.push(`  await page.goto("${action.href}");`)
        break
      case 'click': {
        const optionList: string[] = []
        if (action.button !== 'left') {
          optionList.push(`button: '${action.button}'`)
        }
        if (action.clickCount !== 1) {
          optionList.push(`clickCount: ${action.clickCount}`)
        }
        lines.push(`  await page.locator("${action.locator}").waitFor();`)
        if (optionList.length > 0) {
          lines.push(`  await page.mouse.click(${action.clientX}, ${action.clientY}, { ${optionList.join(', ')} });`)
        }
        else {
          lines.push(`  await page.mouse.click(${action.clientX}, ${action.clientY});`)
        }
        break
      }
    }
  })
  lines.push(`});`)
  return lines.join('\n')
}

export function transformToPlaywrightCode(events: eventWithTime[]) {
  return transformAction(extractAction(events))
}
