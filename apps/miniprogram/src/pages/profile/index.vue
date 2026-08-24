<script setup lang="ts">
import { onShow } from '@dcloudio/uni-app';
import { computed, ref } from 'vue';
import { updateMe, uploadAvatar } from '@/api/toolbox';
import { resolveApiAssetUrl } from '@/config/env';
import { t } from '@/i18n';
import { useAuthStore } from '@/stores/auth';
import { messageForError } from '@/utils/api-error';

const auth = useAuthStore();
const loading = ref(false);
const avatarUrl = computed(() => resolveApiAssetUrl(auth.user?.avatarUrl ?? null));

onShow(() => {
  loading.value = true;
  void auth.refresh()
    .catch((error) => {
      uni.showToast({ title: messageForError(error), icon: 'none' });
    })
    .finally(() => {
      loading.value = false;
    });
});

const changeAvatar = async (): Promise<void> => {
  try {
    const result = await uni.chooseImage({ count: 1, sizeType: ['compressed'] });
    uni.showLoading({ title: t('uploading'), mask: true });
    auth.setUser(await uploadAvatar(result.tempFilePaths[0]));
    uni.hideLoading();
    uni.showToast({ title: t('profileSaved'), icon: 'success' });
  } catch (error) {
    uni.hideLoading();
    const message = error && typeof error === 'object' && 'errMsg' in error
      ? String((error as { errMsg: unknown }).errMsg)
      : '';
    if (!message.includes('cancel')) {
      uni.showToast({ title: t('avatarUploadFailed'), icon: 'none' });
    }
  }
};

const editNickname = async (): Promise<void> => {
  const result = await uni.showModal({
    title: t('editNickname'),
    editable: true,
    placeholderText: t('nicknamePlaceholder'),
    content: auth.user?.nickname ?? '',
    confirmText: t('confirm'),
    cancelText: t('cancel'),
  });
  const nickname = result.content?.trim();
  if (!result.confirm || !nickname) return;
  try {
    auth.setUser(await updateMe(nickname));
    uni.showToast({ title: t('profileSaved'), icon: 'success' });
  } catch (error) {
    uni.showToast({ title: messageForError(error), icon: 'none' });
  }
};
</script>

<template>
  <view class="page profile-page">
    <text class="page-title">{{ t('profile') }}</text>

    <view class="profile-card surface-card">
      <image v-if="avatarUrl" class="profile-avatar" :src="avatarUrl" mode="aspectFill" />
      <view v-else class="profile-avatar profile-avatar--placeholder">
        <view class="avatar-head" />
        <view class="avatar-body" />
      </view>
      <text class="profile-name">{{ auth.user?.nickname || t('wechatUser') }}</text>
    </view>

    <view class="profile-fields surface-card">
      <view class="profile-row" hover-class="profile-row--pressed" @tap="changeAvatar">
        <text class="profile-row__label">{{ t('avatar') }}</text>
        <view class="profile-row__value">
          <image v-if="avatarUrl" class="profile-row__avatar" :src="avatarUrl" mode="aspectFill" />
          <view v-else class="profile-row__avatar profile-row__avatar--placeholder" />
          <text class="chevron">›</text>
        </view>
      </view>
      <view class="profile-separator" />
      <view class="profile-row" hover-class="profile-row--pressed" @tap="editNickname">
        <text class="profile-row__label">{{ t('nickname') }}</text>
        <view class="profile-row__value">
          <text class="profile-row__text">{{ auth.user?.nickname || t('wechatUser') }}</text>
          <text class="chevron">›</text>
        </view>
      </view>
    </view>

    <view v-if="loading" class="loading-mask">{{ t('loading') }}</view>
  </view>
</template>

<style scoped lang="scss">
.profile-page {
  padding-top: calc(env(safe-area-inset-top) + 58px);
}

.profile-card {
  display: flex;
  align-items: center;
  flex-direction: column;
  margin-top: 48px;
  padding: 30px 20px 26px;
}

.profile-avatar {
  width: 104px;
  height: 104px;
  border-radius: 52px;
}

.profile-avatar--placeholder {
  position: relative;
  overflow: hidden;
  background: #d9e8ff;
}

.avatar-head {
  position: absolute;
  top: 25px;
  left: 38px;
  width: 28px;
  height: 28px;
  border-radius: 50%;
  background: #5b9cff;
}

.avatar-body {
  position: absolute;
  bottom: -4px;
  left: 20px;
  width: 64px;
  height: 52px;
  border-radius: 34px 34px 0 0;
  background: #5b9cff;
}

.profile-name {
  margin-top: 16px;
  font-size: 20px;
  font-weight: 650;
}

.profile-fields {
  overflow: hidden;
  margin-top: 22px;
}

.profile-row {
  display: flex;
  height: 70px;
  align-items: center;
  justify-content: space-between;
  padding: 0 18px;
}

.profile-row--pressed { background: rgba(0, 0, 0, 0.03); }
.profile-row__label { font-size: 16px; }
.profile-row__value { display: flex; align-items: center; gap: 10px; }
.profile-row__text { color: #6e6e73; font-size: 15px; }
.profile-row__avatar { width: 38px; height: 38px; border-radius: 19px; }
.profile-row__avatar--placeholder { background: #d9e8ff; }
.profile-separator { height: 1px; margin-left: 18px; background: rgba(60, 60, 67, 0.12); }
.loading-mask { margin-top: 20px; color: #6e6e73; text-align: center; font-size: 14px; }
</style>
