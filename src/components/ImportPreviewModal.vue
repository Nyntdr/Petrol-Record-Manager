<script setup>
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import BaseModal from './BaseModal.vue'
import { useFuelStore } from '../stores/fuel.js'
import { useUiStore } from '../stores/ui.js'

const router = useRouter()
const fuel = useFuelStore()
const ui = useUiStore()
const includePrefs = ref(true)
const busy = ref(false)

const preview = computed(() => ui.importPreview)

async function onMerge() {
  if (!preview.value || busy.value) return
  busy.value = true
  try {
    const res = await fuel.importRecordsMerge(preview.value)
    ui.closeImportPreview()
    ui.showToast(`Imported ${res.added} new records (${res.skipped} duplicates skipped).`, 'success')
    router.push('/records')
  } catch (err) {
    ui.showToast(err?.message || 'Import failed.', 'error')
  } finally {
    busy.value = false
  }
}

async function onOverwrite() {
  if (!preview.value || busy.value) return
  busy.value = true
  try {
    const res = await fuel.importRecordsOverwrite(preview.value, includePrefs.value)
    ui.closeImportPreview()
    ui.showToast(`Replaced local logbook with ${res.replaced} records.`, 'success')
    router.push('/records')
  } catch (err) {
    ui.showToast(err?.message || 'Import failed.', 'error')
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <BaseModal :open="Boolean(preview)" title="Preview backup import" wide @close="ui.closeImportPreview()">
    <div v-if="preview" class="preview-body">
      <div class="preview-stats">
        <div class="preview-stat">
          <span class="lbl">Valid records</span>
          <span class="val tabular">{{ preview.validRecords.length }}</span>
        </div>
        <div class="preview-stat">
          <span class="lbl">New on merge</span>
          <span class="val tabular is-emerald">{{ preview.newRecordCount }}</span>
        </div>
        <div class="preview-stat">
          <span class="lbl">Duplicate IDs</span>
          <span class="val tabular">{{ preview.duplicateIdCount }}</span>
        </div>
        <div class="preview-stat">
          <span class="lbl">Schema version</span>
          <span class="val tabular">v{{ preview.schemaVersion }}</span>
        </div>
      </div>

      <p v-if="preview.likelyDuplicateCount > 0" class="preview-note is-warn">
        {{ preview.likelyDuplicateCount }} record(s) have different IDs but match an existing date, odometer, and cost.
      </p>

      <div v-if="preview.invalidRows.length > 0" class="preview-errors">
        <strong>Skipped {{ preview.invalidRows.length }} invalid row(s):</strong>
        <ul>
          <li v-for="err in preview.invalidRows.slice(0, 5)" :key="err.index">
            Row {{ err.index }}: {{ err.reason }}
          </li>
        </ul>
      </div>

      <p class="preview-hint">
        <strong>Merge</strong> adds only records whose ID is not already saved.
        <strong>Overwrite all</strong> replaces your entire existing logbook with this backup.
      </p>

      <label v-if="preview.prefs" class="switch-row">
        <div>
          <div class="switch-title">Restore preferences on overwrite</div>
          <div class="switch-sub">Currency ({{ preview.prefs.currencySymbol }}), units, efficiency format & theme<span v-if="preview.vehicle"> + vehicle details</span></div>
        </div>
        <span class="switch">
          <input v-model="includePrefs" type="checkbox" />
          <span class="switch-track" />
        </span>
      </label>
    </div>

    <template #footer>
      <button type="button" class="btn btn-ghost" @click="ui.closeImportPreview()">Cancel</button>
      <button type="button" class="btn btn-secondary" :disabled="busy" @click="onOverwrite">
        Overwrite all
      </button>
      <button type="button" class="btn btn-primary" :disabled="busy" @click="onMerge">
        Merge ({{ preview?.newRecordCount || 0 }} new)
      </button>
    </template>
  </BaseModal>
</template>

<style scoped>
.preview-body {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
}

.preview-stats {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: var(--space-3);
}

@media (min-width: 480px) {
  .preview-stats {
    grid-template-columns: repeat(4, 1fr);
  }
}

.preview-stat {
  padding: var(--space-3);
  background-color: var(--bg);
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-sm);
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.preview-stat .lbl {
  font-size: 0.7rem;
  color: var(--text-muted);
}

.preview-stat .val {
  font-size: var(--text-lg);
  font-weight: 700;
  color: var(--text);
}

.preview-stat .val.is-emerald {
  color: var(--primary);
}

.preview-hint {
  font-size: var(--text-xs);
  color: var(--text-secondary);
  line-height: 1.5;
}

.preview-note {
  font-size: var(--text-xs);
  padding: var(--space-3);
  border-radius: var(--radius-sm);
}

.preview-note.is-warn {
  background-color: var(--warning-soft);
  border: 1px solid var(--warning-border);
  color: var(--warning);
}

.preview-errors {
  font-size: var(--text-xs);
  padding: var(--space-3);
  background-color: var(--danger-soft);
  border: 1px solid var(--danger-border);
  border-radius: var(--radius-sm);
  color: var(--danger);
}

.preview-errors ul {
  margin-top: 6px;
  padding-left: 18px;
}
</style>
