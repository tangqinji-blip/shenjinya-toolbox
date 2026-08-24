<script setup lang="ts">
import type { ConversionStatus } from '@toolbox/contracts';
import { computed } from 'vue';
import { conversionStatusLabel } from '@/utils/format';

const props = defineProps<{ status: ConversionStatus }>();
const label = computed(() => conversionStatusLabel(props.status));
</script>

<template>
  <text class="badge" :class="`badge--${status.toLowerCase()}`">{{ label }}</text>
</template>

<style scoped lang="scss">
.badge {
  display: inline-flex;
  padding: 4px 9px;
  border-radius: 999px;
  color: #6e6e73;
  background: rgba(110, 110, 115, 0.1);
  font-size: 11px;
  font-weight: 600;
}

.badge--succeeded { color: #248a3d; background: rgba(52, 199, 89, 0.12); }
.badge--failed { color: #d70015; background: rgba(255, 59, 48, 0.1); }
.badge--processing { color: #0066cc; background: rgba(0, 122, 255, 0.1); }
.badge--queued { color: #9a6700; background: rgba(255, 149, 0, 0.12); }
</style>
