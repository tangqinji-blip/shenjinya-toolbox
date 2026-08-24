<script setup lang="ts">
import type { NoteDto } from '@toolbox/contracts';
import { API_ERROR_CODE } from '@toolbox/contracts';
import { onHide, onLoad, onUnload } from '@dcloudio/uni-app';
import { computed, nextTick, ref, watch } from 'vue';
import { getNote, updateNote } from '@/api/toolbox';
import { ApiClientError } from '@/api/client';
import BackHeader from '@/components/BackHeader.vue';
import { t } from '@/i18n';
import { messageForError } from '@/utils/api-error';

type SaveStatus = 'saving' | 'saved' | 'failed';

const note = ref<NoteDto | null>(null);
const title = ref('');
const content = ref('');
const hydrated = ref(false);
const dirty = ref(false);
const saving = ref(false);
const saveStatus = ref<SaveStatus>('saved');
let saveTimer: ReturnType<typeof setTimeout> | null = null;

const saveStatusLabel = computed(() => {
  if (saveStatus.value === 'saving') return t('saving');
  if (saveStatus.value === 'failed') return t('saveFailed');
  return t('saved');
});

onLoad((options) => {
  if (options?.id) void load(options.id);
});

onHide(() => void saveNow());
onUnload(() => {
  if (saveTimer) clearTimeout(saveTimer);
  void saveNow();
});

watch([title, content], () => {
  if (!hydrated.value) return;
  dirty.value = true;
  saveStatus.value = 'saving';
  scheduleSave();
});

const load = async (id: string): Promise<void> => {
  try {
    const result = await getNote(id);
    hydrated.value = false;
    note.value = result;
    title.value = result.title;
    content.value = result.content;
    dirty.value = false;
    await nextTick();
    hydrated.value = true;
    saveStatus.value = 'saved';
  } catch (error) {
    uni.showToast({ title: messageForError(error), icon: 'none' });
  }
};

const scheduleSave = (): void => {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => void saveNow(), 700);
};

const saveNow = async (): Promise<void> => {
  if (!note.value || !dirty.value || saving.value) return;
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = null;
  saving.value = true;
  dirty.value = false;
  const currentTitle = title.value;
  const currentContent = content.value;
  try {
    const updated = await updateNote(note.value.id, {
      version: note.value.version,
      title: currentTitle,
      content: currentContent,
    });
    note.value = updated;
    saveStatus.value = dirty.value ? 'saving' : 'saved';
    if (dirty.value) scheduleSave();
  } catch (error) {
    dirty.value = true;
    saveStatus.value = 'failed';
    if (error instanceof ApiClientError && error.code === API_ERROR_CODE.NOTE_CONFLICT) {
      await resolveConflict();
    }
  } finally {
    saving.value = false;
  }
};

const resolveConflict = async (): Promise<void> => {
  if (!note.value) return;
  try {
    const latest = await getNote(note.value.id);
    const result = await uni.showModal({
      title: t('noteConflictTitle'),
      content: t('noteConflict'),
      confirmText: t('keepLocal'),
      cancelText: t('useCloud'),
    });
    note.value = latest;
    if (result.confirm) {
      dirty.value = true;
      saveStatus.value = 'saving';
      scheduleSave();
      return;
    }
    hydrated.value = false;
    title.value = latest.title;
    content.value = latest.content;
    dirty.value = false;
    await nextTick();
    hydrated.value = true;
    saveStatus.value = 'saved';
  } catch (error) {
    uni.showToast({ title: messageForError(error), icon: 'none' });
  }
};
</script>

<template>
  <view class="page page--sub editor-page">
    <BackHeader :title="t('notes')" />
    <view class="editor-status" :class="{ 'editor-status--failed': saveStatus === 'failed' }" @tap="saveNow">
      {{ saveStatusLabel }}
    </view>
    <input
      v-model="title"
      class="title-input"
      :placeholder="t('noteTitlePlaceholder')"
      maxlength="120"
    />
    <textarea
      v-model="content"
      class="content-input"
      :placeholder="t('noteContentPlaceholder')"
      maxlength="100000"
      auto-height
    />
  </view>
</template>

<style scoped lang="scss">
.editor-page { background: #fff; }
.editor-status { height: 24px; color: #6e6e73; text-align: right; font-size: 12px; }
.editor-status--failed { color: #ff3b30; }
.title-input { height: 60px; border-bottom: 1px solid rgba(60, 60, 67, 0.12); font-size: 26px; font-weight: 700; }
.content-input { width: 100%; min-height: 60vh; padding-top: 20px; font-size: 16px; line-height: 1.7; }
</style>
