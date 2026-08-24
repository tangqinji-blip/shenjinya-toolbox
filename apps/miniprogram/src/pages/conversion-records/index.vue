<script setup lang="ts">
import type { ConversionJobDto } from '@toolbox/contracts';
import { onReachBottom, onShow } from '@dcloudio/uni-app';
import { ref } from 'vue';
import { listConversions } from '@/api/toolbox';
import BackHeader from '@/components/BackHeader.vue';
import ConversionStatusBadge from '@/components/ConversionStatusBadge.vue';
import { t } from '@/i18n';
import { messageForError } from '@/utils/api-error';
import { conversionTypeLabel, formatDateTime } from '@/utils/format';

const records = ref<ConversionJobDto[]>([]);
const loading = ref(false);
const nextCursor = ref<string | null>(null);

onShow(() => void load(true));
onReachBottom(() => {
  if (nextCursor.value) void load(false);
});

const load = async (reset = true): Promise<void> => {
  if (loading.value) return;
  loading.value = true;
  try {
    const result = await listConversions(
      50,
      reset ? undefined : nextCursor.value ?? undefined,
    );
    records.value = reset ? result.items : [...records.value, ...result.items];
    nextCursor.value = result.nextCursor;
  } catch (error) {
    uni.showToast({ title: messageForError(error), icon: 'none' });
  } finally {
    loading.value = false;
  }
};

const openRecord = (id: string): void => {
  uni.navigateTo({ url: `/pages/conversion/index?jobId=${id}` });
};
</script>

<template>
  <view class="page page--sub">
    <BackHeader :title="t('conversionRecords')" />
    <view v-if="records.length" class="records surface-card">
      <view
        v-for="record in records"
        :key="record.id"
        class="record"
        hover-class="record--pressed"
        @tap="openRecord(record.id)"
      >
        <view class="record__copy">
          <text class="record__title">{{ record.sourceFiles[0]?.originalName || conversionTypeLabel(record.type) }}</text>
          <text class="record__meta">{{ conversionTypeLabel(record.type) }} · {{ formatDateTime(record.createdAt) }}</text>
        </view>
        <ConversionStatusBadge :status="record.status" />
      </view>
    </view>
    <view v-else-if="!loading" class="empty-state surface-card">{{ t('noConversionRecords') }}</view>
    <view v-else class="empty-state">{{ t('loading') }}</view>
  </view>
</template>

<style scoped lang="scss">
.records { overflow: hidden; }
.record { display: flex; min-height: 76px; align-items: center; justify-content: space-between; gap: 12px; padding: 12px 16px; border-bottom: 1px solid rgba(60, 60, 67, 0.1); }
.record:last-child { border-bottom: 0; }
.record--pressed { background: rgba(0, 0, 0, 0.025); }
.record__copy { display: flex; min-width: 0; flex: 1; flex-direction: column; gap: 6px; }
.record__title { overflow: hidden; font-size: 15px; font-weight: 550; text-overflow: ellipsis; white-space: nowrap; }
.record__meta { overflow: hidden; color: #6e6e73; font-size: 11px; text-overflow: ellipsis; white-space: nowrap; }
</style>
