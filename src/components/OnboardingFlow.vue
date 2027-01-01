<script setup>
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { ArrowLeft, ArrowRight, ChevronDown, Fuel, Gauge, ShieldCheck } from 'lucide-vue-next'
import { useSettingsStore } from '../stores/settings.js'
import { useUiStore } from '../stores/ui.js'
import { validateVehicleInput } from '../services/validation.js'

const router = useRouter()
const settings = useSettingsStore()
const ui = useUiStore()

const step = ref(0)
const showVehicleSetup = ref(false)
const totalSteps = 3

// Optional lightweight setup state (never required)
const nickname = ref(settings.vehicle.nickname || '')
const makeModel = ref(settings.vehicle.makeModel || '')
const vehicleType = ref(settings.vehicle.type || '')
const selectedCurrency = ref(settings.prefs.currencySymbol)
const selectedSystem = ref(settings.isMetric ? 'metric' : 'imperial')
const vehicleErrors = ref({})

const isLastStep = computed(() => step.value === totalSteps - 1)
const currencyOptions = ['$', '€', '₹', 'Rs', '£']

async function applyOptionalSetup() {
  if (nickname.value.trim() || makeModel.value.trim() || vehicleType.value.trim()) {
    await settings.saveVehicle({
      nickname: nickname.value,
      makeModel: makeModel.value,
      type: vehicleType.value
    })
  }
  const patch = { currencySymbol: selectedCurrency.value }
  if (selectedSystem.value === 'imperial') {
    patch.distanceUnit = 'miles'
    patch.volumeUnit = 'gal'
    patch.efficiencyFormat = 'MPG'
  } else {
    patch.distanceUnit = 'km'
    patch.volumeUnit = 'L'
    patch.efficiencyFormat = 'km/L'
  }
  if (
    patch.currencySymbol !== settings.prefs.currencySymbol ||
    patch.distanceUnit !== settings.prefs.distanceUnit
  ) {
    await settings.updatePrefs(patch)
  }
}

async function finish(skipped = false) {
  if (!skipped && showVehicleSetup.value) {
    const res = validateVehicleInput({
      nickname: nickname.value,
      makeModel: makeModel.value,
      type: vehicleType.value
    })
    vehicleErrors.value = res.errors
    if (!res.valid) return
    await applyOptionalSetup()
  }
  await settings.completeOnboarding(skipped)
}

async function openPrivacyNotice() {
  if (settings.onboardingManuallyOpen) {
    settings.closeOnboardingTemporarily()
  }
  router.push('/privacy')
}

function next() {
  if (step.value < totalSteps - 1) {
    step.value += 1
  } else {
    finish(false)
  }
}

function prev() {
  if (step.value > 0) step.value -= 1
}

function onKeyDown(e) {
  if (ui.hasOpenModal) return
  const tag = e.target?.tagName ? e.target.tagName.toLowerCase() : ''
  const isTyping = tag === 'input' || tag === 'textarea' || tag === 'select'
  if (e.key === 'Escape') {
    e.preventDefault()
    finish(true)
    return
  }
  if (isTyping) return
  if (e.key === 'ArrowRight') {
    e.preventDefault()
    next()
  } else if (e.key === 'ArrowLeft') {
    e.preventDefault()
    prev()
  }
}

let prevOverflow = ''
onMounted(() => {
  prevOverflow = document.body.style.overflow
  document.body.style.overflow = 'hidden'
  window.addEventListener('keydown', onKeyDown)
})
onUnmounted(() => {
  document.body.style.overflow = prevOverflow || ''
  window.removeEventListener('keydown', onKeyDown)
})
</script>

<template>
  <div
    class="onboarding-backdrop"
    role="dialog"
    aria-modal="true"
    aria-label="Welcome to FuelTrack Garnus"
  >
    <div class="onboarding-card">
      <!-- Top Bar: Brand & Progress -->
      <div class="onboarding-top">
        <div class="brand-row">
          <span class="brand-mark" aria-hidden="true">
            <Fuel :size="15" :stroke-width="2.2" />
          </span>
          <span class="brand-name">FuelTrack Garnus</span>
        </div>

        <button type="button" class="skip-link" @click="finish(true)">
          Skip introduction
        </button>
      </div>

      <div class="progress-track" :aria-label="`Step ${step + 1} of ${totalSteps}`">
        <span
          v-for="i in totalSteps"
          :key="i"
          class="progress-seg"
          :class="{ 'is-active': i - 1 <= step }"
        />
      </div>

      <!-- Screen Content -->
      <div class="step-body">
        <!-- Screen 1: Welcome -->
        <div v-if="step === 0" class="step-panel">
          <div class="gauge-accent" aria-hidden="true">
            <svg viewBox="0 0 240 42" class="odometer-line">
              <line x1="0" y1="30" x2="240" y2="30" stroke="currentColor" stroke-opacity="0.18" stroke-width="1" />
              <g v-for="tick in 25" :key="tick">
                <line
                  :x1="(tick - 1) * 10"
                  :y1="tick % 5 === 1 ? 16 : 23"
                  :x2="(tick - 1) * 10"
                  y2="30"
                  stroke="currentColor"
                  :stroke-opacity="tick <= 17 ? 0.45 : 0.16"
                  :stroke-width="tick % 5 === 1 ? 1.5 : 1"
                />
              </g>
              <line x1="160" y1="8" x2="160" y2="36" stroke="var(--primary)" stroke-width="2" />
              <circle cx="160" cy="8" r="2.5" fill="var(--primary)" />
            </svg>
          </div>

          <p class="step-eyebrow">Step 1 of 3 · Welcome</p>
          <h1 class="step-title">Your fuel expenses, finally in one place.</h1>
          <p class="step-lead">
            Keep track of every fill-up, understand your spending, and discover how efficiently your vehicle consumes fuel.
          </p>

          <ul class="feature-list">
            <li>Record fuel expenses in seconds — no account needed.</li>
            <li>Track odometer progress and full-to-full mileage.</li>
            <li>Understand monthly spending and fuel price shifts.</li>
            <li>Keep your records privately on your own device.</li>
          </ul>
        </div>

        <!-- Screen 2: Efficiency -->
        <div v-else-if="step === 1" class="step-panel">
          <div class="step-icon-row" aria-hidden="true">
            <Gauge :size="20" class="accent-icon" />
            <span class="step-eyebrow">Step 2 of 3 · How mileage works</span>
          </div>
          <h1 class="step-title">Accurate full-to-full efficiency.</h1>
          <p class="step-lead">
            FuelTrack Garnus calculates mileage using the standard full-tank method rather than rough estimates.
          </p>

          <ol class="explain-list">
            <li>
              <strong>Start with a full tank.</strong>
              <span>Your first full fill-up sets the baseline odometer reading.</span>
            </li>
            <li>
              <strong>Log partial fills anytime.</strong>
              <span>If you only top up partway, FuelTrack Garnus carries that volume forward automatically.</span>
            </li>
            <li>
              <strong>Fill full again to measure.</strong>
              <span>The next full tank calculates exact distance driven divided by total fuel consumed.</span>
            </li>
          </ol>

          <p class="step-note">
            Efficiency charts and averages appear once you have enough full-tank records — no placeholder numbers.
          </p>
        </div>

        <!-- Screen 3: Privacy & Optional Setup -->
        <div v-else class="step-panel">
          <div class="step-icon-row" aria-hidden="true">
            <ShieldCheck :size="20" class="primary-icon" />
            <span class="step-eyebrow">Step 3 of 3 · Privacy & ownership</span>
          </div>
          <h1 class="step-title">Your records belong to you.</h1>
          <p class="step-lead">
            FuelTrack Garnus stores your fuel records locally on your device using IndexedDB. You do not need an account, email, or cloud sync to use its core features.
          </p>

          <ul class="feature-list">
            <li>Your records are not sent to a FuelTrack Garnus account or central database.</li>
            <li>Export or restore JSON and CSV backups whenever you choose.</li>
            <li>Delete individual entries or reset everything directly in Settings.</li>
          </ul>

          <div class="privacy-link-row">
            <button type="button" class="btn-link" @click="openPrivacyNotice">
              Read the full Privacy Notice
            </button>
          </div>

          <!-- Optional lightweight vehicle & units setup -->
          <div class="optional-setup">
            <button
              type="button"
              class="optional-toggle"
              :aria-expanded="String(showVehicleSetup)"
              @click="showVehicleSetup = !showVehicleSetup"
            >
              <span>Optional: set currency, units & vehicle details</span>
              <ChevronDown :size="15" class="chevron" :class="{ 'is-open': showVehicleSetup }" />
            </button>

            <div v-if="showVehicleSetup" class="optional-body">
              <div class="setup-row">
                <div class="field">
                  <span class="field-label">Units</span>
                  <div class="segmented segmented-full">
                    <button
                      type="button"
                      class="segmented-btn"
                      :class="{ 'is-active': selectedSystem === 'metric' }"
                      @click="selectedSystem = 'metric'"
                    >
                      km · L
                    </button>
                    <button
                      type="button"
                      class="segmented-btn"
                      :class="{ 'is-active': selectedSystem === 'imperial' }"
                      @click="selectedSystem = 'imperial'"
                    >
                      mi · gal
                    </button>
                  </div>
                </div>

                <div class="field">
                  <span class="field-label">Currency</span>
                  <div class="chip-group">
                    <button
                      v-for="sym in currencyOptions"
                      :key="sym"
                      type="button"
                      class="chip"
                      :class="{ 'is-active': selectedCurrency === sym }"
                      @click="selectedCurrency = sym"
                    >
                      {{ sym }}
                    </button>
                  </div>
                </div>
              </div>

              <div class="setup-row">
                <div class="field">
                  <label class="field-label" for="ob-nickname">Vehicle nickname</label>
                  <input
                    id="ob-nickname"
                    v-model="nickname"
                    type="text"
                    class="input"
                    :class="{ 'is-error': vehicleErrors.nickname }"
                    placeholder="e.g. Daily Commuter"
                    @input="delete vehicleErrors.nickname"
                  />
                  <p v-if="vehicleErrors.nickname" class="field-error">{{ vehicleErrors.nickname }}</p>
                </div>
                <div class="field">
                  <label class="field-label" for="ob-make">Make / model</label>
                  <input
                    id="ob-make"
                    v-model="makeModel"
                    type="text"
                    class="input"
                    :class="{ 'is-error': vehicleErrors.makeModel }"
                    placeholder="e.g. Honda Civic"
                    @input="delete vehicleErrors.makeModel"
                  />
                  <p v-if="vehicleErrors.makeModel" class="field-error">{{ vehicleErrors.makeModel }}</p>
                </div>
              </div>

              <div class="field">
                <label class="field-label" for="ob-type">Vehicle type</label>
                <input
                  id="ob-type"
                  v-model="vehicleType"
                  type="text"
                  class="input"
                  :class="{ 'is-error': vehicleErrors.type }"
                  placeholder="e.g. Hatchback, Motorcycle, SUV"
                  @input="delete vehicleErrors.type"
                />
                <p v-if="vehicleErrors.type" class="field-error">{{ vehicleErrors.type }}</p>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- Footer Navigation -->
      <div class="onboarding-foot">
        <button
          v-if="step > 0"
          type="button"
          class="btn btn-secondary"
          @click="prev"
        >
          <ArrowLeft :size="15" />
          <span>Previous</span>
        </button>
        <span v-else />

        <button type="button" class="btn btn-primary" @click="next">
          <span>{{ isLastStep ? 'Get started' : 'Next' }}</span>
          <ArrowRight v-if="!isLastStep" :size="15" />
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.onboarding-backdrop {
  position: fixed;
  inset: 0;
  z-index: 90;
  background-color: var(--bg);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: var(--space-4);
  overflow-y: auto;
}

.onboarding-card {
  width: 100%;
  max-width: 560px;
  background-color: var(--surface);
  border: 1px solid var(--border);
  border-radius: var(--radius-xl);
  padding: var(--space-6);
  display: flex;
  flex-direction: column;
  gap: var(--space-5);
  box-shadow: var(--shadow-modal);
  margin: auto;
}

@media (max-width: 480px) {
  .onboarding-card {
    padding: var(--space-5);
  }
}

.onboarding-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
}

.brand-row {
  display: flex;
  align-items: center;
  gap: 8px;
}

.brand-mark {
  width: 26px;
  height: 26px;
  border-radius: var(--radius-xs);
  background-color: var(--primary);
  color: #062118;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

[data-theme="light"] .brand-mark {
  color: #FFFFFF;
}

.brand-name {
  font-size: var(--text-sm);
  font-weight: 700;
  letter-spacing: -0.02em;
}

.skip-link {
  background: none;
  border: 0;
  font-size: var(--text-xs);
  font-weight: 500;
  color: var(--text-muted);
  cursor: pointer;
  padding: 4px 2px;
}

.skip-link:hover {
  color: var(--text);
}

.progress-track {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 6px;
}

.progress-seg {
  height: 3px;
  border-radius: var(--radius-full);
  background-color: var(--border);
  transition: background-color var(--dur-base) var(--ease-out);
}

.progress-seg.is-active {
  background-color: var(--primary);
}

.step-body {
  min-height: 260px;
}

.step-panel {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
}

.gauge-accent {
  color: var(--text-secondary);
  margin-bottom: var(--space-1);
}

.odometer-line {
  width: 100%;
  max-width: 240px;
  height: auto;
  display: block;
}

.step-icon-row {
  display: flex;
  align-items: center;
  gap: 8px;
}

.accent-icon {
  color: var(--accent);
}

.primary-icon {
  color: var(--primary);
}

.step-eyebrow {
  font-size: 0.7rem;
  font-weight: 600;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--text-muted);
}

.step-title {
  font-size: clamp(1.35rem, 3.5vw, 1.7rem);
  font-weight: 700;
  letter-spacing: -0.025em;
  line-height: 1.2;
  color: var(--text);
}

.step-lead {
  font-size: var(--text-sm);
  color: var(--text-secondary);
  line-height: 1.6;
}

.feature-list {
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding-top: var(--space-1);
}

.feature-list li {
  position: relative;
  padding-left: 16px;
  font-size: var(--text-sm);
  color: var(--text);
  line-height: 1.45;
}

.feature-list li::before {
  content: "";
  position: absolute;
  left: 0;
  top: 8px;
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background-color: var(--primary);
}

.explain-list {
  list-style: none;
  counter-reset: item;
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
}

.explain-list li {
  counter-increment: item;
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding-left: 30px;
  position: relative;
  font-size: var(--text-sm);
}

.explain-list li::before {
  content: counter(item);
  position: absolute;
  left: 0;
  top: 2px;
  width: 20px;
  height: 20px;
  border-radius: var(--radius-xs);
  background-color: var(--surface-elevated);
  border: 1px solid var(--border);
  font-size: 0.72rem;
  font-weight: 700;
  color: var(--accent);
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.explain-list strong {
  color: var(--text);
  font-weight: 600;
}

.explain-list span {
  color: var(--text-secondary);
  font-size: var(--text-xs);
  line-height: 1.45;
}

.step-note {
  font-size: var(--text-xs);
  color: var(--text-muted);
  padding: var(--space-3);
  background-color: var(--bg);
  border-left: 2px solid var(--border);
  border-radius: 0 var(--radius-xs) var(--radius-xs) 0;
  line-height: 1.5;
}

.privacy-link-row {
  padding-top: var(--space-1);
}

.optional-setup {
  border-top: 1px solid var(--border-subtle);
  padding-top: var(--space-3);
}

.optional-toggle {
  width: 100%;
  background: none;
  border: 0;
  padding: 4px 0;
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: var(--text-xs);
  font-weight: 600;
  color: var(--text-secondary);
  cursor: pointer;
}

.optional-toggle:hover {
  color: var(--text);
}

.chevron {
  transition: transform var(--dur-base) var(--ease-out);
}

.chevron.is-open {
  transform: rotate(180deg);
}

.optional-body {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  padding-top: var(--space-3);
}

.setup-row {
  display: grid;
  grid-template-columns: 1fr;
  gap: var(--space-3);
}

@media (min-width: 480px) {
  .setup-row {
    grid-template-columns: 1fr 1fr;
  }
}

.optional-body .input {
  height: 38px;
  font-size: var(--text-sm);
}

.onboarding-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
  padding-top: var(--space-4);
  border-top: 1px solid var(--border-subtle);
}
</style>
