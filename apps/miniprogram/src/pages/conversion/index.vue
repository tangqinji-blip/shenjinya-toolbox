<script setup lang="ts">
import type {
  ConversionJobDto,
  ConversionOutputDto,
  ConversionType,
  StoredFileDto,
} from '@toolbox/contracts';
import { CONVERSION_STATUS, CONVERSION_TYPE } from '@toolbox/contracts';
import { onHide, onLoad, onShow, onUnload } from '@dcloudio/uni-app';
import { computed, ref } from 'vue';
import {
  createConversion,
  getConversion,
  retryConversion,
  uploadSourceFile,
} from '@/api/toolbox';
import { downloadAuthenticated } from '@/api/client';
import BackHeader from '@/components/BackHeader.vue';
import ConversionStatusBadge from '@/components/ConversionStatusBadge.vue';
import { t } from '@/i18n';
import { useAuthStore } from '@/stores/auth';
import { messageForError } from '@/utils/api-error';
import {
  conversionTypeLabel,
  formatDateTime,
  formatFileSize,
} from '@/utils/format';

interface LocalFile {
  path: string;
  name: string;
  size: number;
}

interface GenericFileChooser {
  chooseFile(options: {
    count: number;
    extension: string[];
  }): Promise<{ tempFiles: Array<{ path: string; name?: string; size: number }> }>;
}

const auth = useAuthStore();
const type = ref<ConversionType>(CONVERSION_TYPE.PDF_TO_WORD);
const localFiles = ref<LocalFile[]>([]);
const uploadedFiles = ref<StoredFileDto[]>([]);
const job = ref<ConversionJobDto | null>(null);
const working = ref(false);
const uploadProgress = ref(0);
let pollTimer: ReturnType<typeof setInterval> | null = null;

const title = computed(() => conversionTypeLabel(type.value));
const isImagesToPdf = computed(() => type.value === CONVERSION_TYPE.IMAGES_TO_PDF);
const canStart = computed(
  () => localFiles.value.length > 0 && !working.value && !job.value,
);

onLoad((options) => {
  const requestedType = options?.type as ConversionType | undefined;
  if (requestedType && Object.values(CONVERSION_TYPE).includes(requestedType)) {
    type.value = requestedType;
  }
  if (options?.jobId) void loadJob(options.jobId);
});

onHide(stopPolling);
onUnload(stopPolling);
onShow(() => {
  if (
    job.value &&
    (job.value.status === CONVERSION_STATUS.QUEUED ||
      job.value.status === CONVERSION_STATUS.PROCESSING)
  ) {
    void loadJob(job.value.id);
  }
});

const chooseFiles = async (): Promise<void> => {
  try {
    if (isImagesToPdf.value) {
      const remaining = Math.max(1, 20 - localFiles.value.length);
      const result = await uni.chooseImage({
        count: Math.min(9, remaining),
        sizeType: ['original', 'compressed'],
      });
      const imageFiles = Array.isArray(result.tempFiles)
        ? result.tempFiles
        : [result.tempFiles];
      const selected = imageFiles.map((file, index) => ({
        path: result.tempFilePaths[index],
        name: `image-${localFiles.value.length + index + 1}.jpg`,
        size: file.size,
      }));
      localFiles.value = [...localFiles.value, ...selected].slice(0, 20);
      return;
    }

    const extensions = type.value === CONVERSION_TYPE.WORD_TO_PDF
      ? ['docx']
      : ['pdf'];

    // #ifdef MP-WEIXIN
    const messageResult = await (
      uni as unknown as {
        chooseMessageFile(options: {
          count: number;
          type: 'file';
          extension: string[];
        }): Promise<{
          tempFiles: Array<{ path: string; name: string; size: number }>;
        }>;
      }
    ).chooseMessageFile({
      count: 1,
      type: 'file',
      extension: extensions,
    });
    localFiles.value = messageResult.tempFiles.map((file) => ({
      path: file.path,
      name: file.name,
      size: file.size,
    }));
    return;
    // #endif

    // #ifndef MP-WEIXIN
    const chooser = uni as unknown as GenericFileChooser;
    if (!chooser.chooseFile) {
      uni.showToast({ title: t('fileSelectUnavailable'), icon: 'none' });
      return;
    }
    const genericResult = await chooser.chooseFile({ count: 1, extension: extensions });
    localFiles.value = genericResult.tempFiles.map((file) => ({
      path: file.path,
      name: file.name || t('unnamedFile'),
      size: file.size,
    }));
    // #endif
  } catch (error) {
    const message = error && typeof error === 'object' && 'errMsg' in error
      ? String((error as { errMsg: unknown }).errMsg)
      : '';
    if (!message.includes('cancel')) {
      uni.showToast({ title: t('invalidFileSelection'), icon: 'none' });
    }
  }
};

const removeFile = (index: number): void => {
  if (working.value) return;
  localFiles.value.splice(index, 1);
};

const start = async (): Promise<void> => {
  if (!canStart.value) return;
  working.value = true;
  uploadedFiles.value = [];
  uploadProgress.value = 0;
  try {
    await auth.ensureLogin();
    for (const [index, file] of localFiles.value.entries()) {
      const uploaded = await uploadSourceFile(file.path, (progress) => {
        uploadProgress.value = Math.round(
          ((index + progress / 100) / localFiles.value.length) * 100,
        );
      });
      uploadedFiles.value.push(uploaded);
    }
    job.value = await createConversion(
      type.value,
      uploadedFiles.value.map((file) => file.id),
    );
    uni.showToast({ title: t('conversionStarted'), icon: 'success' });
    startPolling();
  } catch (error) {
    uni.showToast({ title: messageForError(error), icon: 'none' });
  } finally {
    working.value = false;
  }
};

async function loadJob(id: string): Promise<void> {
  try {
    await auth.ensureLogin();
    job.value = await getConversion(id);
    type.value = job.value.type;
    if (
      job.value.status === CONVERSION_STATUS.QUEUED ||
      job.value.status === CONVERSION_STATUS.PROCESSING
    ) {
      startPolling();
    }
  } catch (error) {
    uni.showToast({ title: messageForError(error), icon: 'none' });
  }
}

function startPolling(): void {
  stopPolling();
  if (!job.value) return;
  pollTimer = setInterval(() => {
    if (!job.value) return;
    void getConversion(job.value.id)
      .then((result) => {
        job.value = result;
        if (
          result.status !== CONVERSION_STATUS.QUEUED &&
          result.status !== CONVERSION_STATUS.PROCESSING
        ) {
          stopPolling();
        }
      })
      .catch(() => undefined);
  }, 2_000);
}

function stopPolling(): void {
  if (pollTimer) clearInterval(pollTimer);
  pollTimer = null;
}

const retry = async (): Promise<void> => {
  if (!job.value || working.value) return;
  working.value = true;
  try {
    job.value = await retryConversion(job.value.id);
    startPolling();
  } catch (error) {
    uni.showToast({ title: messageForError(error), icon: 'none' });
  } finally {
    working.value = false;
  }
};

const openOutput = async (output: ConversionOutputDto): Promise<void> => {
  try {
    uni.showLoading({ title: t('loading'), mask: true });
    const path = await downloadAuthenticated(output.downloadPath);
    uni.hideLoading();
    if (output.kind === 'JPEG' || output.kind === 'PNG' || output.kind === 'WEBP') {
      uni.previewImage({ urls: [path], current: path });
    } else {
      await uni.openDocument({ filePath: path, showMenu: true });
    }
  } catch {
    uni.hideLoading();
    uni.showToast({ title: t('downloadFailed'), icon: 'none' });
  }
};
</script>

<template>
  <view class="page page--sub">
    <BackHeader :title="title" />

    <view v-if="!job" class="upload-card surface-card">
      <view class="upload-icon">＋</view>
      <text class="upload-title">{{ isImagesToPdf ? t('chooseImages') : t('chooseFile') }}</text>
      <text class="upload-hint">{{ t('conversionHint') }}</text>
      <button class="secondary-button choose-button" :disabled="working" @tap="chooseFiles">
        {{ localFiles.length && isImagesToPdf ? t('addImages') : isImagesToPdf ? t('chooseImages') : t('chooseFile') }}
      </button>
    </view>

    <view v-if="!job && localFiles.length" class="selected-section">
      <text class="section-title">{{ t('selectedFiles') }}</text>
      <view class="selected-list surface-card">
        <view v-for="(file, index) in localFiles" :key="`${file.path}-${index}`" class="selected-file">
          <view class="selected-file__copy">
            <text class="selected-file__name">{{ file.name }}</text>
            <text class="selected-file__size">{{ formatFileSize(file.size) }}</text>
          </view>
          <text v-if="!working" class="selected-file__remove" @tap="removeFile(index)">×</text>
        </view>
      </view>
      <view v-if="working" class="upload-progress">
        <view class="upload-progress__fill" :style="{ width: `${uploadProgress}%` }" />
      </view>
      <button class="primary-button start-button" :disabled="!canStart" @tap="start">
        {{ working ? t('uploading') : t('startConversion') }}
      </button>
    </view>

    <view v-if="job" class="job-card surface-card">
      <view class="job-header">
        <view class="job-copy">
          <text class="job-title">{{ job.sourceFiles[0]?.originalName || title }}</text>
          <text class="job-time">{{ formatDateTime(job.createdAt) }}</text>
        </view>
        <ConversionStatusBadge :status="job.status" />
      </view>

      <view class="job-progress">
        <view class="job-progress__fill" :style="{ width: `${job.progress}%` }" />
      </view>
      <text v-if="job.errorMessage" class="job-error">{{ t('conversionCreateFailed') }}</text>

      <view v-if="job.outputs.length" class="output-list">
        <view
          v-for="output in job.outputs"
          :key="output.id"
          class="output-item"
          hover-class="output-item--pressed"
          @tap="openOutput(output)"
        >
          <view class="output-copy">
            <text class="output-name">{{ output.originalName }}</text>
            <text class="output-size">{{ formatFileSize(output.size) }}</text>
          </view>
          <text class="output-action">{{ t('preview') }}</text>
        </view>
      </view>

      <button
        v-if="job.status === CONVERSION_STATUS.FAILED"
        class="secondary-button retry-button"
        :disabled="working"
        @tap="retry"
      >
        {{ t('retry') }}
      </button>
    </view>
  </view>
</template>

<style scoped lang="scss">
.upload-card { display: flex; align-items: center; flex-direction: column; padding: 34px 24px 28px; text-align: center; }
.upload-icon { display: flex; width: 64px; height: 64px; align-items: center; justify-content: center; border-radius: 20px; color: #007aff; background: rgba(0, 122, 255, 0.1); font-size: 34px; font-weight: 300; }
.upload-title { margin-top: 18px; font-size: 20px; font-weight: 650; }
.upload-hint { max-width: 280px; margin-top: 10px; color: #6e6e73; font-size: 13px; line-height: 1.5; }
.choose-button { width: 100%; margin-top: 24px; }
.selected-section { margin-top: 26px; }
.selected-section > .section-title { display: block; margin-bottom: 12px; }
.selected-list { overflow: hidden; }
.selected-file { display: flex; min-height: 66px; align-items: center; justify-content: space-between; padding: 10px 16px; border-bottom: 1px solid rgba(60, 60, 67, 0.1); }
.selected-file:last-child { border-bottom: 0; }
.selected-file__copy { display: flex; min-width: 0; flex: 1; flex-direction: column; gap: 5px; }
.selected-file__name { overflow: hidden; font-size: 14px; text-overflow: ellipsis; white-space: nowrap; }
.selected-file__size { color: #6e6e73; font-size: 11px; }
.selected-file__remove { padding: 12px; color: #aeaeb2; font-size: 24px; }
.upload-progress, .job-progress { overflow: hidden; height: 5px; margin-top: 16px; border-radius: 999px; background: rgba(0, 122, 255, 0.1); }
.upload-progress__fill, .job-progress__fill { height: 100%; border-radius: inherit; background: #007aff; transition: width 200ms ease; }
.start-button { width: 100%; margin-top: 16px; }
.job-card { padding: 20px; }
.job-header { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; }
.job-copy { display: flex; min-width: 0; flex: 1; flex-direction: column; gap: 6px; }
.job-title { overflow: hidden; font-size: 17px; font-weight: 650; text-overflow: ellipsis; white-space: nowrap; }
.job-time, .output-size { color: #6e6e73; font-size: 11px; }
.job-error { display: block; margin-top: 14px; color: #d70015; font-size: 13px; line-height: 1.5; }
.output-list { margin-top: 20px; border-top: 1px solid rgba(60, 60, 67, 0.1); }
.output-item { display: flex; min-height: 64px; align-items: center; justify-content: space-between; gap: 10px; border-bottom: 1px solid rgba(60, 60, 67, 0.1); }
.output-item--pressed { opacity: 0.6; }
.output-copy { display: flex; min-width: 0; flex: 1; flex-direction: column; gap: 5px; }
.output-name { overflow: hidden; font-size: 14px; text-overflow: ellipsis; white-space: nowrap; }
.output-action { color: #007aff; font-size: 13px; }
.retry-button { width: 100%; margin-top: 20px; }
</style>
