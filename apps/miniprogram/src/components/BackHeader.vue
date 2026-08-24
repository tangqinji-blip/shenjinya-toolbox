<script setup lang="ts">
import { t } from '@/i18n';

defineProps<{ title: string }>();

const back = (): void => {
  uni.navigateBack({ fail: () => uni.switchTab({ url: '/pages/toolbox/index' }) });
};
</script>

<template>
  <view class="header">
    <view class="header__back" :aria-label="t('back')" @tap="back">‹</view>
    <text class="header__title">{{ title }}</text>
    <view class="header__space" />
  </view>
</template>

<style scoped lang="scss">
.header {
  display: flex;
  height: 44px;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 20px;
}

.header__back,
.header__space {
  width: 44px;
}

.header__back {
  color: #007aff;
  font-size: 38px;
  font-weight: 300;
  line-height: 40px;
}

.header__title {
  overflow: hidden;
  font-size: 17px;
  font-weight: 600;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
