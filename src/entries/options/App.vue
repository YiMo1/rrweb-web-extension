<script setup lang="ts">
import { Delete, Download, Edit, Switch, VideoPlay, WarningFilled } from '@element-plus/icons-vue'
import { useFileDialog, useUrlSearchParams } from '@vueuse/core'
import dayjs from 'dayjs'
import {
  ElButton,
  ElButtonGroup,
  ElDialog,
  ElEmpty,
  ElForm,
  ElFormItem,
  ElInput,
  ElInputTag,
  ElMessage,
  ElPopconfirm,
  ElRow,
  ElSpace,
  ElTable,
  ElTableColumn,
  ElTag,
} from 'element-plus'
import { nanoid } from 'nanoid'
import { Player } from 'rrweb-player'
import { nextTick, onBeforeMount, ref, shallowRef, useTemplateRef } from 'vue'
import { useLockFn } from 'vue-hooks-plus'

import { addSession, deleteSessions, downloadSessions, getAllSessions, getEvents, transformToPlaywrightCode, updateSession } from '~/utils/index.ts'

import type { eventWithTime } from '@rrweb/types'
import type { FormRules } from 'element-plus'
import type { Session } from '~/types/index.ts'

const rootRef = useTemplateRef('root')
const formRef = useTemplateRef('form')
const tableRef = useTemplateRef('table')

const replayDialogVisible = ref(false)
const formDialogVisible = ref(false)
const player = shallowRef<Player | null>(null)
const list = ref<Session[]>([])
const selection = ref<Session[]>([])
const deleteRows = useLockFn(async (ids: string[]) => {
  const set = new Set(ids)
  await deleteSessions(ids)
  ElMessage.success('删除成功')
  list.value = list.value.filter(item => !set.has(item.id))
})

const form = ref({ id: '', name: '', tags: [] as string[], note: '' })
const rules = ref<FormRules<typeof form>>({
  name: [{ required: true, message: '名称是必须的' }],
})
function submit() {
  formRef.value?.validate(async (valid) => {
    if (!valid) return
    const index = list.value.findIndex(item => item.id === form.value.id)
    const newSession = {
      ...list.value[index],
      ...form.value,
      modifyTimestamp: Date.now(),
      tags: [...new Set(form.value.tags)],
    }
    await updateSession(newSession)
    list.value[index] = newSession
    formDialogVisible.value = false
  })
}

async function play(id: string) {
  replayDialogVisible.value = true
  await nextTick()
  const { width, height } = rootRef.value!.getBoundingClientRect()
  const events = await getEvents(id)
  player.value = new Player({
    target: rootRef.value!,
    props: { events, width, height: height - 80, UNSAFE_replayCanvas: true, maxScale: 0 },
  })
}

const { open, onChange, files } = useFileDialog({ accept: '.json', reset: true, multiple: false })
onChange(loadFile)
function loadFile() {
  if (!files.value || files.value.length < 1) return
  const [file] = files.value
  const fs = new FileReader()
  fs.addEventListener('load', async () => {
    const { events, ...rest } = JSON.parse(fs.result as string) as Session & { events: eventWithTime[] }
    const session: Session = {
      ...rest,
      id: nanoid(),
      createTimestamp: Date.now(),
      modifyTimestamp: Date.now(),
    }
    await addSession(session, events)
    list.value.unshift(session)
    ElMessage.success('导入成功')
  })
  fs.readAsText(file)
}

const params = useUrlSearchParams('history')
async function initList() {
  list.value = []
  const res = await getAllSessions()
  list.value = res
}
onBeforeMount(async () => {
  await initList()
  const index = list.value.findIndex(item => item.id === params.session)
  if (index !== -1 && tableRef.value) {
    tableRef.value.setCurrentRow(list.value[index])
    document.querySelectorAll('.el-table__row')[index].scrollIntoView({ behavior: 'smooth' })
  }
})

const transformDialogVisible = ref(false)
const code = ref('')

async function opentransformDialog(id: string) {
  transformDialogVisible.value = true
  const events = await getEvents(id)
  code.value = transformToPlaywrightCode(events)
}
</script>

<template>
  <ElRow justify="end">
    <ElButtonGroup class="p-4">
      <ElButton type="primary" @click="initList">
        刷新
      </ElButton>
      <ElButton type="primary" @click="open()">
        导入
      </ElButton>
      <ElButton
        :disabled="selection.length < 1"
        type="primary"
        @click="() => downloadSessions(selection.map(({ id }) => id))"
      >
        下载
      </ElButton>
      <ElPopconfirm
        confirm-button-text="是"
        cancel-button-text="否"
        :width="240"
        confirm-button-type="danger"
        :icon="WarningFilled"
        title="确认要选中的所有数据吗？"
        :hide-after="50"
        @confirm="() => deleteRows(selection.map(({ id }) => id))"
      >
        <template #reference>
          <ElButton :disabled="selection.length < 1" type="danger">
            删除
          </ElButton>
        </template>
      </ElPopconfirm>
    </ElButtonGroup>
  </ElRow>
  <ElTable
    ref="table"
    highlight-current-row
    :data="list"
    row-key="id"
    current-row-key="i9OJoHaBb4WXK8WSiolLI"
    show-overflow-tooltip
    @selection-change="value => selection = value"
  >
    <template #empty>
      <ElEmpty :image-size="200" description="暂无数据" />
    </template>
    <template #default>
      <ElTableColumn fixed align="center" type="selection" :width="55" />
      <ElTableColumn fixed align="center" type="index" label="序号" :min-width="55" />
      <ElTableColumn fixed align="center" prop="name" label="名称" :min-width="200" />
      <!-- @vue-generic {Session} -->
      <ElTableColumn
        align="center"
        label="标签"
        :tooltip-formatter="({ row }) => row.tags.join(', ')"
        :min-width="200"
      >
        <template #default="{ row }">
          <ElSpace>
            <ElTag v-for="tag in row.tags" :key="tag" disable-transitions>
              {{ tag }}
            </ElTag>
          </ElSpace>
        </template>
      </ElTableColumn>
      <ElTableColumn prop="note" align="center" label="备注" :min-width="140" />
      <!-- @vue-generic {Session} -->
      <ElTableColumn
        align="center"
        label="修改时间"
        :min-width="160"
        :formatter="(row) => dayjs(row.modifyTimestamp).format('YYYY-MM-DD HH:mm:ss')"
      />
      <!-- @vue-generic {Session} -->
      <ElTableColumn
        align="center"
        label="创建时间"
        :min-width="160"
        :formatter="(row) => dayjs(row.createTimestamp).format('YYYY-MM-DD HH:mm:ss')"
      />
      <!-- @vue-generic {Session} -->
      <ElTableColumn align="center" label="操作" fixed="right" :width="260">
        <template #default="{ row }">
          <ElButtonGroup type="primary">
            <ElButton :icon="VideoPlay" @click="() => play(row.id)" />
            <ElButton :icon="Download" @click="() => downloadSessions([row.id])" />
            <ElButton
              :icon="Edit"
              @click="() => {
                formDialogVisible = true
                form = { id: row.id, name: row.name, tags: [...row.tags], note: row.note }
              }"
            />
            <ElButton :icon="Switch" @click="() => opentransformDialog(row.id)" />
            <ElPopconfirm
              confirm-button-text="是"
              cancel-button-text="否"
              :width="200"
              confirm-button-type="danger"
              :icon="WarningFilled"
              title="确认要删除这条数据吗？"
              :hide-after="50"
              @confirm="() => deleteRows([row.id])"
            >
              <template #reference>
                <ElButton type="danger" :icon="Delete" />
              </template>
            </ElPopconfirm>
          </ElButtonGroup>
        </template>
      </ElTableColumn>
    </template>
  </ElTable>
  <ElDialog
    v-model="replayDialogVisible"
    destroy-on-close
    center
    header-class="mb-4"
    body-class="flex-1"
    :close-on-click-modal="false"
    class="w-[90vw] h-[90vh] my-[5vh] flex flex-col"
    :before-close="(done) => {
      player?.getReplayer().destroy()
      done()
    }"
  >
    <div ref="root" class="h-full select-none" />
  </ElDialog>
  <ElDialog
    v-model="formDialogVisible"
    destroy-on-close
    title="编辑录制信息"
    :close-on-click-modal="false"
    header-class="mb-4"
  >
    <ElForm ref="form" :model="form" label-width="auto" :rules="rules">
      <ElFormItem label="名称" prop="name">
        <ElInput v-model="form.name" placeholder="请输入名称" />
      </ElFormItem>
      <ElFormItem label="标签" prop="tags">
        <ElInputTag
          v-model="form.tags"
          tag-type="primary"
          placeholder="请输入标签"
        />
      </ElFormItem>
      <ElFormItem label="备注" prop="note">
        <ElInput v-model="form.note" placeholder="请输入备注" />
      </ElFormItem>
    </ElForm>
    <template #footer>
      <ElButton type="primary" @click="submit">
        确定
      </ElButton>
      <ElButton @click="formDialogVisible = false">
        取消
      </ElButton>
    </template>
  </ElDialog>
  <ElDialog
    v-model="transformDialogVisible"
    title="转化至 Playright 代码"
    class="w-[90vw] h-[90vh] my-[5vh] flex flex-col"
    body-class="flex-1 overflow-auto"
    :close-on-click-modal="false"
  >
    <pre>{{ code }}</pre>
  </ElDialog>
</template>
