<script setup lang="ts">
import { Operation } from '@element-plus/icons-vue'
import { useDateFormat, useTimestamp } from '@vueuse/core'
import { ElButton, ElButtonGroup, ElRow, ElSpace, ElText } from 'element-plus'
import { nanoid } from 'nanoid'
import { onBeforeMount, onUnmounted, ref, watch } from 'vue'

import { addSession, CONNECT_NAME, EXTENSION_NAME, MESSAGE_TYPE, STORAGE_KEY } from '../utils/index.ts'

import type { MessageData, RecordStatus, Session } from '../types/index.ts'

interface State {
  startTimestamp: number
  status: RecordStatus
}

const props = defineProps<{ tabId: number }>()
const port = chrome.runtime.connect({ name: CONNECT_NAME.POPUP + props.tabId })
const startTimestamp = ref(0)
const status = ref<RecordStatus>('idle')
const now = useTimestamp()
const formatted = useDateFormat(now, 'YYYY-MM-DD HH:mm:ss')
const key = `${STORAGE_KEY.RECORD_STATUS}_${props.tabId}`
const storage = chrome.storage.local
const time = useDateFormat(() => now.value - startTimestamp.value, 'mm:ss')
const loading = ref(false)

function generateSession(): Session {
  return {
    id: nanoid(),
    name: formatted.value,
    tags: [],
    createTimestamp: now.value,
    modifyTimestamp: now.value,
  }
}

function handleClick(type: typeof MESSAGE_TYPE.START_RECORD | typeof MESSAGE_TYPE.STOP_RECORD) {
  port.postMessage({
    payload: null,
    source: EXTENSION_NAME,
    type,
  } satisfies MessageData)
  loading.value = true
}

watch([status, startTimestamp], () => {
  storage.set({ [key]: { startTimestamp: startTimestamp.value, status: status.value } })
})

onBeforeMount(() => {
  storage.get(key).then((res) => {
    if (!Object.hasOwn(res, key)) return
    const state = res[key] as Partial<State>
    startTimestamp.value = state.startTimestamp ?? startTimestamp.value
    status.value = state.status ?? status.value
  })
  port.onMessage.addListener(async (msg) => {
    if (!msg || msg.source !== EXTENSION_NAME) return
    const message = msg as MessageData
    switch (message.type) {
      case MESSAGE_TYPE.RECORD_STARTED:
        loading.value = false
        startTimestamp.value = now.value
        status.value = 'recording'
        break
      case MESSAGE_TYPE.RECORD_STOPPED:
        await addSession(generateSession(), message.payload)
        loading.value = false
        status.value = 'idle'
        break
      case MESSAGE_TYPE.SCRIPT_READY:
        status.value = 'idle'
        break
    }
  })
})

onUnmounted(() => {
  port.disconnect()
  storage.set({ [key]: { startTimestamp: startTimestamp.value, status: status.value } })
})
</script>

<template>
  <ElSpace direction="vertical" fill class="w-full">
    <ElRow justify="space-between">
      <ElText class="select-none">
        自动化录制插件
      </ElText>
      <ElButtonGroup>
        <ElButton size="small" :icon="Operation" />
      </ElButtonGroup>
    </ElRow>
    <ElText v-if="status === 'recording'" type="primary" class="select-none">
      已录制时长：{{ time }}
    </ElText>
    <ElButton
      v-if="status !== 'recording'"
      type="primary"
      :disabled="status === 'prepare'"
      :loading="loading"
      @click="() => handleClick(MESSAGE_TYPE.START_RECORD)"
    >
      开始录制
    </ElButton>
    <ElButton v-else :loading="loading" type="danger" @click="() => handleClick(MESSAGE_TYPE.STOP_RECORD)">
      结束录制
    </ElButton>
  </ElSpace>
</template>

<style>
* {
  margin: 0;
  padding: 0;
  box-sizing: border-box;
}

#app {
  width: 300px;
  padding: 5%;
}
</style>
