<script setup lang="ts">
import type { ConversionJobDto, ConversionType } from '@toolbox/contracts';
import { CONVERSION_TYPE } from '@toolbox/contracts';
import { onShow } from '@dcloudio/uni-app';
import { ref } from 'vue';
import { listConversions } from '@/api/toolbox';
import BackHeader from '@/components/BackHeader.vue';
import ConversionStatusBadge from '@/components/ConversionStatusBadge.vue';
import { t } from '@/i18n';
import { useAuthStore } from '@/stores/auth';
import { conversionTypeLabel, formatDateTime } from '@/utils/format';

const auth = useAuthStore();
const records = ref<ConversionJobDto[]>([]);

const tools: Array<{
  type: ConversionType;
  title: ReturnType<typeof t>;
  description: ReturnType<typeof t>;
  tone: string;
}> = [
  { type: CONVERSION_TYPE.PDF_TO_WORD, title: t('pdfToWord'), description: t('pdfToWordDescription'), tone: 'blue' },
  { type: CONVERSION_TYPE.WORD_TO_PDF, title: t('wordToPdf'), description: t('wordToPdfDescription'), tone: 'orange' },
  { type: CONVERSION_TYPE.PDF_TO_IMAGES, title: t('pdfToImages'), description: t('pdfToImagesDescription'), tone: 'green' },
  { type: CONVERSION_TYPE.IMAGES_TO_PDF, title: t('imagesToPdf'), description: t('imagesToPdfDescription'), tone: 'purple' },
];

onShow(() => {
  void auth.ensureLogin()
    .then(() => listConversions(3))
    .then((result) => {
      records.value = result.items;
    })
    .catch(() => undefined);
});

const openTool = (type: ConversionType): void => {
  uni.navigateTo({ url: `/pages/conversion/index?type=${type}` });
};

const openRecord = (id: string): void => {
  uni.navigateTo({ url: `/pages/conversion/index?jobId=${id}` });
};

const openAllRecords = (): void => {
  uni.navigateTo({ url: '/pages/conversion-records/index' });
};
</script>

<template>
  <view class="page page--sub">
    <BackHeader :title="t('documentConversion')" />

    <view class="tool-grid">
      <view
        v-for="tool in tools"
        :key="tool.type"
        class="tool-card surface-card"
        hover-class="tool-card--pressed"
        @tap="openTool(tool.type)"
      >
        <view class="tool-icon" :class="`tool-icon--${tool.tone}`">⇄</view>
        <text class="tool-title">{{ tool.title }}</text>
        <text class="tool-description">{{ tool.description }}</text>
      </view>
    </view>

    <view class="section-header">
      <text class="section-title">{{ t('recentConversions') }}</text>
      <text class="section-action" @tap="openAllRecords">{{ t('viewAll') }}</text>
    </view>

    <view v-if="records.length" class="record-list surface-card">
      <view
        v-for="(record, index) in records"
        :key="record.id"
        class="record-item"
        :class="{ 'record-item--border': index > 0 }"
        @tap="openRecord(record.id)"
      >
        <view class="record-copy">
          <text class="record-title">{{ record.sourceFiles[0]?.originalName || conversionTypeLabel(record.type) }}</text>
          <text class="record-meta">{{ conversionTypeLabel(record.type) }} · {{ formatDateTime(record.createdAt) }}</text>
        </view>
        <ConversionStatusBadge :status="record.status" />
      </view>
    </view>
    <view v-else class="empty-state surface-card">{{ t('noConversionRecords') }}</view>
  </view>
</template>

<style scoped lang="scss">
.tool-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 14px;
}

.tool-card {
  display: flex;
  min-height: 176px;
  flex-direction: column;
  padding: 18px;
}

.tool-card--pressed { opacity: 0.75; transform: scale(0.985); }
.tool-icon { display: flex; width: 46px; height: 46px; align-items: center; justify-content: center; border-radius: 14px; font-size: 24px; font-weight: 600; }
.tool-icon--blue { color: #007aff; background: rgba(0, 122, 255, 0.1); }
.tool-icon--orange { color: #d97706; background: rgba(255, 149, 0, 0.12); }
.tool-icon--green { color: #248a3d; background: rgba(52, 199, 89, 0.12); }
.tool-icon--purple { color: #7d4bc7; background: rgba(175, 82, 222, 0.11); }
.tool-title { margin-top: 16px; font-size: 17px; font-weight: 650; }
.tool-description { margin-top: 7px; color: #6e6e73; font-size: 12px; line-height: 1.45; }
.record-list { overflow: hidden; }
.record-item { display: flex; min-height: 72px; align-items: center; justify-content: space-between; gap: 12px; padding: 12px 16px; }
.record-item--border { border-top: 1px solid rgba(60, 60, 67, 0.12); }
.record-copy { display: flex; min-width: 0; flex: 1; flex-direction: column; gap: 5px; }
.record-title { overflow: hidden; font-size: 15px; font-weight: 550; text-overflow: ellipsis; white-space: nowrap; }
.record-meta { overflow: hidden; color: #6e6e73; font-size: 11px; text-overflow: ellipsis; white-space: nowrap; }
</style>
