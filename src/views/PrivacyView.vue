<script setup>
import { ShieldCheck } from 'lucide-vue-next'
import InfoLayout from '../components/InfoLayout.vue'
import { APP_NAME, APP_VERSION, MAINTAINER_CONTACT, PRIVACY_LAST_UPDATED } from '../config/appInfo.js'
</script>

<template>
  <InfoLayout
    title="Privacy Notice"
    :subtitle="`Plain-language summary of how ${APP_NAME} handles your data.`"
  >
    <div class="trust-strip">
      <ShieldCheck :size="18" />
      <div>
        <strong>Local-first storage</strong>
        <p>Your fuel records are stored on this device. No account or cloud database is required.</p>
      </div>
    </div>

    <section>
      <h2>1. Information stored</h2>
      <p>FuelTrack Garnus may store the following information that you enter or configure:</p>
      <ul>
        <li>Fuel fill-up dates and times.</li>
        <li>Odometer readings.</li>
        <li>Fuel quantities and fuel expenses.</li>
        <li>Fuel station names, fuel type labels, and optional notes.</li>
        <li>Optional vehicle details (nickname, make/model, type).</li>
        <li>Application preferences (currency, units, efficiency format, theme, view layout).</li>
        <li>Onboarding completion state and last JSON backup timestamp.</li>
      </ul>
      <p>Fuel efficiency and expense statistics are calculated in memory from your saved records.</p>
    </section>

    <section>
      <h2>2. Where your data is stored</h2>
      <p>
        Fuel records and application preferences are stored locally in your browser's IndexedDB database
        (<code>fueltrack_db</code>). If you upgraded from an earlier version, legacy <code>localStorage</code>
        keys are migrated once into IndexedDB and kept intact as a local fallback until you clear browser storage.
      </p>
      <p>
        The core application does not require a user account and does not use a centralized application database.
      </p>
    </section>

    <section>
      <h2>3. Online data transmission</h2>
      <p>
        FuelTrack Garnus does not intentionally transmit fuel records, odometer readings, station information, or personal
        expense history to any remote server.
      </p>
      <p>
        The app does not include analytics scripts, advertising trackers, behavioral monitoring, error-reporting
        services, or external font/icon CDNs. All application assets and icons are bundled locally.
      </p>
      <p>
        When you first load the app or check for updates, your browser makes normal network requests to the hosting
        server to fetch the application files and service worker updates. The hosting provider and browser may
        independently process standard connection details such as IP addresses or request logs under their own policies.
      </p>
    </section>

    <section>
      <h2>4. Data ownership and control</h2>
      <p>You can manage your data at any time from Settings and Records:</p>
      <ul>
        <li>Export your records as JSON (with preferences) or CSV.</li>
        <li>Import previously exported JSON backups with validation and preview.</li>
        <li>Edit or delete individual fill-up records.</li>
        <li>Delete all records, reset preferences, or perform a complete application reset.</li>
      </ul>
    </section>

    <section>
      <h2>5. Data retention</h2>
      <p>
        Records remain stored locally on your device until you delete them, reset the application, or clear the
        relevant browser storage. Depending on your browser or operating system, uninstalling the app, clearing site
        data, or running device cleanup utilities may permanently remove local records.
      </p>
    </section>

    <section>
      <h2>6. Device security</h2>
      <p>
        FuelTrack Garnus does <strong>not</strong> encrypt records at rest inside IndexedDB. Browser-managed local storage
        is not equivalent to encrypted storage. Protect your device with a screen lock and avoid sharing unlocked
        devices or browser profiles if your records are private.
      </p>
    </section>

    <section>
      <h2>7. Backups</h2>
      <p>
        Exported JSON and CSV files contain your fuel expense and vehicle information in plain text. Once downloaded,
        those files are outside FuelTrack Garnus's local browser storage boundary — store them securely.
      </p>
    </section>

    <section>
      <h2>8. Project & version information</h2>
      <p v-if="MAINTAINER_CONTACT">
        Project contact: <strong>{{ MAINTAINER_CONTACT }}</strong>
      </p>
      <p v-else>
        FuelTrack Garnus is a personal open-style utility project. No separate commercial entity or dedicated support email
        is configured in this build.
      </p>
      <p class="meta-note">Version {{ APP_VERSION }} · Last updated {{ PRIVACY_LAST_UPDATED }}</p>
    </section>
  </InfoLayout>
</template>
