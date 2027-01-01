<script setup>
import { Database } from 'lucide-vue-next'
import InfoLayout from '../components/InfoLayout.vue'
</script>

<template>
  <InfoLayout
    title="Data & Storage"
    subtitle="How IndexedDB, unit conversion, backups, and resets work under the hood."
  >
    <div class="trust-strip">
      <Database :size="18" />
      <div>
        <strong>IndexedDB v1 (fueltrack_db)</strong>
        <p>Structured, offline-capable storage scoped strictly to this browser origin.</p>
      </div>
    </div>

    <section>
      <h2>How records are stored</h2>
      <p>
        FuelTrack Garnus stores fill-ups in an IndexedDB object store named <code>records</code>, keyed by record ID.
        Preferences, optional vehicle details, view mode, migration status, backup timestamp, and onboarding state
        live separately in the <code>meta</code> object store so they never mix with your fuel entries.
      </p>
    </section>

    <section>
      <h2>Canonical measurement units</h2>
      <p>
        Distances are persisted in <strong>kilometres (km)</strong> and volumes in <strong>litres (L)</strong>.
        Switching to Imperial (<code>mi · gal</code>) converts values for display and CSV export without altering your
        underlying records.
      </p>
    </section>

    <section>
      <h2>Legacy localStorage migration</h2>
      <p>
        When upgrading from the earlier vanilla JavaScript version, FuelTrack Garnus reads <code>petrol_tracker_prefs</code>
        first to detect whether your legacy records were stored in imperial or metric units, converts if necessary,
        verifies the IndexedDB write, and records a completion marker. Original <code>localStorage</code> keys are
        left untouched as a safety fallback.
      </p>
    </section>

    <section>
      <h2>Browser persistence & quotas</h2>
      <p>
        FuelTrack Garnus asks the browser for persistent storage via <code>navigator.storage.persist()</code> where supported.
        Browsers still decide whether to grant it, and clearing site data or uninstalling can remove records. Keeping
        occasional JSON backups is recommended.
      </p>
    </section>

    <section>
      <h2>Deletion & resets</h2>
      <ul>
        <li><strong>Delete individual record:</strong> removes a single entry and recalculates neighboring legs.</li>
        <li><strong>Delete all records:</strong> clears the <code>records</code> store while keeping preferences and vehicle details.</li>
        <li><strong>Reset preferences:</strong> restores default currency, units, efficiency format, theme, and view mode while keeping records.</li>
        <li><strong>Complete reset:</strong> removes all records, preferences, optional vehicle details, backup timestamp, and onboarding state.</li>
      </ul>
    </section>
  </InfoLayout>
</template>
