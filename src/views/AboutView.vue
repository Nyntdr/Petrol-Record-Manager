<script setup>
import { ShieldCheck } from 'lucide-vue-next'
import InfoLayout from '../components/InfoLayout.vue'
import { APP_NAME, APP_VERSION, MAINTAINER_CONTACT, RELEASE_LABEL } from '../config/appInfo.js'
</script>

<template>
  <InfoLayout
    :title="`About ${APP_NAME}`"
    subtitle="A personal fuel expense and mileage journal designed to work offline."
  >
    <div class="trust-strip">
      <ShieldCheck :size="18" />
      <div>
        <strong>Local-first storage</strong>
        <p>Your fuel records are stored on this device. No account or cloud database is required.</p>
      </div>
    </div>

    <section>
      <h2>Project overview</h2>
      <p>
        FuelTrack Garnus started as a personal replacement for tracking petrol fill-ups inside a plain notes app. The goal
        is simple: make logging a fill-up fast, calculate honest full-to-full mileage, and keep your fuel history under
        your own control.
      </p>
    </section>

    <section>
      <h2>Release information</h2>
      <ul>
        <li><strong>Application:</strong> {{ APP_NAME }}</li>
        <li><strong>Version:</strong> {{ APP_VERSION }}</li>
        <li><strong>Release:</strong> {{ RELEASE_LABEL }}</li>
        <li v-if="MAINTAINER_CONTACT"><strong>Maintainer:</strong> {{ MAINTAINER_CONTACT }}</li>
      </ul>
    </section>

    <section>
      <h2>Technology</h2>
      <ul>
        <li><strong>Interface:</strong> Vue 3 (Composition API) &amp; Vue Router</li>
        <li><strong>State:</strong> Pinia</li>
        <li><strong>Storage:</strong> IndexedDB (browser-local, canonical km &amp; L)</li>
        <li><strong>Charts &amp; icons:</strong> Custom SVG charts &amp; bundled Lucide icons</li>
        <li><strong>Offline support:</strong> Workbox service worker generated at build time</li>
      </ul>
      <p class="meta-note">No backend server, user accounts, telemetry, or external font/CDN services are used.</p>
    </section>
  </InfoLayout>
</template>
