<script setup>
import InfoLayout from '../components/InfoLayout.vue'
import { APP_VERSION, PRIVACY_LAST_UPDATED } from '../config/appInfo.js'
</script>

<template>
  <InfoLayout
    title="Terms of Use"
    subtitle="Practical expectations for using this personal fuel logbook."
  >
    <section>
      <h2>1. Intended purpose</h2>
      <p>
        FuelTrack Garnus is a personal tool for recording fuel fill-ups, tracking expenses, and reviewing vehicle fuel
        consumption on your own device.
      </p>
    </section>

    <section>
      <h2>2. Your responsibility for entered data</h2>
      <p>
        You are responsible for the accuracy of dates, odometer readings, volumes, costs, station names, and any other
        information you enter or import into FuelTrack Garnus, as well as keeping backups of data that matters to you.
      </p>
    </section>

    <section>
      <h2>3. Mileage and cost estimates</h2>
      <p>
        Fuel efficiency, cost-per-distance, and trend figures are calculated strictly from the records you supply.
        Pump calibration, partial fill accuracy, odometer errors, or driving conditions affect real-world results.
        FuelTrack Garnus does not guarantee vehicle performance, mechanical condition, or financial accuracy.
      </p>
    </section>

    <section>
      <h2>4. Local storage availability</h2>
      <p>
        Because FuelTrack Garnus stores data inside your browser, it cannot guarantee that local storage will remain intact
        indefinitely across browser updates, device resets, storage pressure, or manual data clearing.
      </p>
    </section>

    <section>
      <h2>5. As-is availability</h2>
      <p>
        FuelTrack Garnus is provided as-is for personal use, subject to any rights or protections that apply under the laws
        of your jurisdiction and cannot be excluded.
      </p>
      <p class="meta-note">Version {{ APP_VERSION }} · Last updated {{ PRIVACY_LAST_UPDATED }}</p>
    </section>
  </InfoLayout>
</template>
