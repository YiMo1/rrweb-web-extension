import { createApp } from 'vue'

import 'element-plus/dist/index.css'
import 'virtual:uno.css'

import App from './App.vue'

browser.tabs
  .query({ active: true, currentWindow: true })
  .then(([tab]) => createApp(App, { tabId: tab.id }).mount('#app'))
