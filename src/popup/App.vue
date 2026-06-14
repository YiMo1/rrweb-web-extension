<script setup lang="ts">
import { Operation } from '@element-plus/icons-vue'
import { useTimestamp } from '@vueuse/core'
import dayjs from 'dayjs'
import { ElButton, ElButtonGroup, ElLink, ElRow, ElSpace, ElText } from 'element-plus'
import { nanoid } from 'nanoid'
import { computed, onBeforeMount, onUnmounted, ref, watch } from 'vue'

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
const key = `${STORAGE_KEY.RECORD_STATUS}_${props.tabId}`
const storage = chrome.storage.local
const time = computed(() => dayjs(now.value - startTimestamp.value).format('mm:ss'))
const loading = ref(false)
const newSession = ref<Session | null>(null)

function generateSession(): Session {
  return {
    id: nanoid(),
    name: dayjs(now.value).format('YYYY-MM-DD HH:mm:ss'),
    tags: [],
    note: '',
    createTimestamp: now.value,
    modifyTimestamp: now.value,
  }
}

function openOptionsPage() {
  chrome.runtime.openOptionsPage()
}

watch([status, startTimestamp], () => {
  storage.set({ [key]: { startTimestamp: startTimestamp.value, status: status.value } })
})

onBeforeMount(async () => {
  const res = await storage.get(key)
  if (!Object.hasOwn(res, key)) return
  const state = res[key] as Partial<State>
  startTimestamp.value = state.startTimestamp ?? startTimestamp.value
  status.value = state.status ?? status.value
})

onBeforeMount(() => {
  port.onMessage.addListener(async (msg) => {
    if (!msg || msg.source !== EXTENSION_NAME) return
    const message = msg as MessageData
    switch (message.type) {
      case MESSAGE_TYPE.RECORD_STARTED:
        loading.value = false
        startTimestamp.value = now.value
        status.value = 'recording'
        break
      case MESSAGE_TYPE.RECORD_STOPPED: {
        const session = generateSession()
        await addSession(session, message.payload)
        newSession.value = session
        loading.value = false
        status.value = 'idle'
        break
      }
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
  <ElSpace direction="vertical" fill class="w-[300px] p-4">
    <ElRow justify="space-between">
      <ElText class="select-none">
        自动化录制插件
      </ElText>
      <ElButtonGroup>
        <ElButton size="small" :icon="Operation" @click="openOptionsPage" />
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
      @click="() => {
        newSession = null
        port.postMessage({
          payload: null,
          source: EXTENSION_NAME,
          type: MESSAGE_TYPE.START_RECORD,
        } satisfies MessageData)
        loading = true
      }"
    >
      开始录制
    </ElButton>
    <ElButton
      v-else
      :loading="loading"
      type="danger"
      @click="() => {
        port.postMessage({
          payload: null,
          source: EXTENSION_NAME,
          type: MESSAGE_TYPE.STOP_RECORD,
        } satisfies MessageData)
        loading = true
      }"
    >
      结束录制
    </ElButton>
    <ElRow v-if="newSession" class="w-0">
      <ElText>新的录制文件：</ElText>
      <ElLink class="link w-0 flex-1 max-w-fit" :href="`../options/index.html?session=${newSession.id}`" target="_blank">
        {{ newSession.name }}
      </ElLink>
    </elrow>
  </ElSpace>
</template>

<style lang="css" scoped>
.link :deep(.el-link__inner) {
  display: inline;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
