<script setup lang="ts">
import { onShow } from '@dcloudio/uni-app';
import { t } from '@/i18n';
import { useAuthStore } from '@/stores/auth';

const auth = useAuthStore();

onShow(() => {
  void auth.ensureLogin().catch(() => undefined);
});

const openDocumentTools = (): void => {
  uni.navigateTo({ url: '/pages/document-tools/index' });
};

const openNotes = (): void => {
  uni.navigateTo({ url: '/pages/notes/index' });
};
</script>

<template>
  <view class="page toolbox-page">
    <text class="page-title">{{ t('toolbox') }}</text>
    <text class="page-subtitle">{{ t('toolboxSubtitle') }}</text>

    <view class="module-list">
      <view class="module-card surface-card" hover-class="module-card--pressed" @tap="openDocumentTools">
        <view class="module-icon module-icon--document">
          <view class="document-glyph">⇄</view>
        </view>
        <view class="module-copy">
          <text class="module-title">{{ t('documentConversion') }}</text>
          <text class="module-description">{{ t('documentConversionDescription') }}</text>
        </view>
        <text class="chevron">›</text>
      </view>

      <view class="module-card surface-card" hover-class="module-card--pressed" @tap="openNotes">
        <view class="module-icon module-icon--note">
          <view class="note-glyph">✎</view>
        </view>
        <view class="module-copy">
          <text class="module-title">{{ t('notes') }}</text>
          <text class="module-description">{{ t('notesDescription') }}</text>
        </view>
        <text class="chevron">›</text>
      </view>
    </view>
  </view>
</template>

<style scoped lang="scss">
.toolbox-page {
  padding-top: calc(env(safe-area-inset-top) + 58px);
}

.module-list {
  display: flex;
  flex-direction: column;
  gap: 18px;
  margin-top: 48px;
}

.module-card {
  display: flex;
  min-height: 148px;
  align-items: center;
  padding: 24px 20px;
  transition: transform 120ms ease, opacity 120ms ease;
}

.module-card--pressed {
  opacity: 0.78;
  transform: scale(0.985);
}

.module-icon {
  display: flex;
  width: 66px;
  height: 66px;
  flex: 0 0 66px;
  align-items: center;
  justify-content: center;
  border-radius: 20px;
}

.module-icon--document {
  color: #007aff;
  background: rgba(0, 122, 255, 0.1);
}

.module-icon--note {
  color: #c78600;
  background: rgba(255, 190, 45, 0.16);
}

.document-glyph,
.note-glyph {
  font-size: 34px;
  font-weight: 500;
}

.module-copy {
  display: flex;
  min-width: 0;
  flex: 1;
  flex-direction: column;
  gap: 8px;
  margin-left: 18px;
}

.module-title {
  font-size: 20px;
  font-weight: 650;
}

.module-description {
  color: #6e6e73;
  font-size: 14px;
  line-height: 1.5;
}
</style>
