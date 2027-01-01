import { createRouter, createWebHistory } from 'vue-router'
import DashboardView from '../views/DashboardView.vue'
import RecordsView from '../views/RecordsView.vue'
import AddFillupView from '../views/AddFillupView.vue'
import InsightsView from '../views/InsightsView.vue'
import SettingsView from '../views/SettingsView.vue'
import PrivacyView from '../views/PrivacyView.vue'
import DataStorageView from '../views/DataStorageView.vue'
import TermsView from '../views/TermsView.vue'
import AboutView from '../views/AboutView.vue'

const routes = [
  { path: '/', name: 'dashboard', component: DashboardView, meta: { title: 'Dashboard' } },
  { path: '/records', name: 'records', component: RecordsView, meta: { title: 'Records' } },
  { path: '/add', name: 'add', component: AddFillupView, meta: { title: 'Add Fill-up' } },
  { path: '/records/:id/edit', name: 'edit', component: AddFillupView, meta: { title: 'Edit Fill-up' } },
  { path: '/insights', name: 'insights', component: InsightsView, meta: { title: 'Insights' } },
  { path: '/settings', name: 'settings', component: SettingsView, meta: { title: 'Settings' } },
  { path: '/privacy', name: 'privacy', component: PrivacyView, meta: { title: 'Privacy Notice', infoPage: true } },
  { path: '/data-storage', name: 'data-storage', component: DataStorageView, meta: { title: 'Data & Storage', infoPage: true } },
  { path: '/terms', name: 'terms', component: TermsView, meta: { title: 'Terms of Use', infoPage: true } },
  { path: '/about', name: 'about', component: AboutView, meta: { title: 'About', infoPage: true } },
  { path: '/:pathMatch(.*)*', redirect: '/' }
]

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes,
  scrollBehavior() {
    return { top: 0 }
  }
})

// Support legacy PWA shortcut hashes (#add, #records) installed before the Vue migration.
router.beforeEach((to) => {
  if (to.path === '/' && to.hash) {
    const hashMap = {
      '#add': '/add',
      '#records': '/records',
      '#insights': '/insights',
      '#settings': '/settings'
    }
    const target = hashMap[to.hash] || (to.hash.startsWith('#/') ? to.hash.slice(1) : null)
    if (target) return { path: target, replace: true }
  }
  return true
})

router.afterEach((to) => {
  if (typeof document !== 'undefined') {
    const section = to.meta?.title ? `${to.meta.title} · ` : ''
    document.title = `${section}FuelTrack Garnus`
  }
})

export default router
