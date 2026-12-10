<script setup lang="ts">
import { ref, watch } from 'vue'

const props = withDefaults(
  defineProps<{
    modelValue: number
    step?: number
    min?: number
    max?: number
    precision?: number
    axis?: 'x' | 'y' | 'z'
  }>(),
  {
    step: 0.0625,
    precision: 4,
    axis: undefined,
    min: undefined,
    max: undefined,
  },
)

const emit = defineEmits<{ 'update:modelValue': [value: number] }>()

const focused = ref(false)
const text = ref(format(props.modelValue))

watch(
  () => props.modelValue,
  (value) => {
    if (!focused.value) text.value = format(value)
  },
)

function format(value: number): string {
  if (!Number.isFinite(value)) return '0'
  const fixed = Number(value.toFixed(props.precision))
  return String(Object.is(fixed, -0) ? 0 : fixed)
}

function commit() {
  let value = Number(text.value)
  if (!Number.isFinite(value)) value = props.modelValue
  if (props.min !== undefined) value = Math.max(props.min, value)
  if (props.max !== undefined) value = Math.min(props.max, value)
  value = Number(value.toFixed(props.precision))
  text.value = format(value)
  if (value !== props.modelValue) emit('update:modelValue', value)
}

function handleKey(event: KeyboardEvent) {
  if (event.key === 'Enter') {
    ;(event.target as HTMLInputElement).blur()
  } else if (event.key === 'Escape') {
    text.value = format(props.modelValue)
    ;(event.target as HTMLInputElement).blur()
  }
}

function handleBlur() {
  focused.value = false
  commit()
}
</script>

<template>
  <label class="number-input" :class="axis ? `axis-${axis}` : ''">
    <span v-if="axis" class="axis-tag">{{ axis.toUpperCase() }}</span>
    <input
      v-model="text"
      type="number"
      inputmode="decimal"
      :step="step"
      spellcheck="false"
      @focus="focused = true"
      @blur="handleBlur"
      @keydown="handleKey"
    />
  </label>
</template>

<style scoped lang="scss">
.number-input {
  display: flex;
  align-items: center;
  gap: 4px;
  min-width: 0;
  height: 26px;
  padding: 0 6px;
  background: var(--bg-input);
  border: 1px solid var(--border);
  border-radius: 5px;
  transition: border-color 0.12s ease, background 0.12s ease;

  &:focus-within {
    border-color: var(--accent);
    background: var(--bg-input-focus);
  }

  &.axis-x .axis-tag {
    color: #ff7a7a;
  }

  &.axis-y .axis-tag {
    color: #86d97a;
  }

  &.axis-z .axis-tag {
    color: #7aa8ff;
  }

  input {
    width: 100%;
    min-width: 0;
    height: 100%;
    border: 0;
    outline: 0;
    padding: 0;
    color: var(--text);
    background: transparent;
    font-family: var(--font-mono);
    font-size: 11px;
    font-variant-numeric: tabular-nums;
  }

  input::-webkit-outer-spin-button,
  input::-webkit-inner-spin-button {
    margin: 0;
    appearance: none;
  }
}

.axis-tag {
  font-size: 9px;
  font-weight: 700;
  letter-spacing: 0.04em;
  color: var(--text-faint);
  flex: 0 0 auto;
}
</style>
