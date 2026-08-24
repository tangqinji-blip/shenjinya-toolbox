<script setup lang="ts">
import type { NoteDto } from '@toolbox/contracts';
import { onReachBottom, onShow } from '@dcloudio/uni-app';
import { ref } from 'vue';
import {
  createNote,
  deleteNote,
  listNotes,
  updateNote,
} from '@/api/toolbox';
import BackHeader from '@/components/BackHeader.vue';
import { t } from '@/i18n';
import { useAuthStore } from '@/stores/auth';
import { messageForError } from '@/utils/api-error';
import { formatDateTime } from '@/utils/format';

const auth = useAuthStore();
const notes = ref<NoteDto[]>([]);
const query = ref('');
const loading = ref(false);
const nextCursor = ref<string | null>(null);
let searchTimer: ReturnType<typeof setTimeout> | null = null;

onShow(() => void load(true));
onReachBottom(() => {
  if (nextCursor.value) void load(false);
});

const load = async (reset = true): Promise<void> => {
  if (loading.value) return;
  loading.value = true;
  try {
    await auth.ensureLogin();
    const result = await listNotes(
      query.value.trim(),
      reset ? undefined : nextCursor.value ?? undefined,
    );
    notes.value = reset ? result.items : [...notes.value, ...result.items];
    nextCursor.value = result.nextCursor;
  } catch (error) {
    uni.showToast({ title: messageForError(error), icon: 'none' });
  } finally {
    loading.value = false;
  }
};

const onSearchInput = (event: Event): void => {
  query.value = (event as unknown as { detail: { value: string } }).detail.value;
  if (searchTimer) clearTimeout(searchTimer);
  searchTimer = setTimeout(() => void load(true), 300);
};

const create = async (): Promise<void> => {
  try {
    const note = await createNote();
    uni.navigateTo({ url: `/pages/note-editor/index?id=${note.id}` });
  } catch (error) {
    uni.showToast({ title: messageForError(error), icon: 'none' });
  }
};

const open = (id: string): void => {
  uni.navigateTo({ url: `/pages/note-editor/index?id=${id}` });
};

const togglePin = async (note: NoteDto): Promise<void> => {
  try {
    await updateNote(note.id, {
      version: note.version,
      isPinned: !note.isPinned,
    });
    await load(true);
  } catch (error) {
    uni.showToast({ title: messageForError(error), icon: 'none' });
  }
};

const remove = async (note: NoteDto): Promise<void> => {
  const result = await uni.showModal({
    title: t('deleteNoteTitle'),
    content: t('deleteNoteContent'),
    confirmText: t('delete'),
    confirmColor: '#ff3b30',
    cancelText: t('cancel'),
  });
  if (!result.confirm) return;
  try {
    await deleteNote(note.id);
    notes.value = notes.value.filter((item) => item.id !== note.id);
  } catch (error) {
    uni.showToast({ title: messageForError(error), icon: 'none' });
  }
};
</script>

<template>
  <view class="page page--sub notes-page">
    <BackHeader :title="t('notes')" />

    <view class="notes-toolbar">
      <view class="search-box">
        <text class="search-icon">⌕</text>
        <input
          class="search-input"
          :placeholder="t('searchNotes')"
          :value="query"
          confirm-type="search"
          @input="onSearchInput"
          @confirm="load"
        />
      </view>
      <button class="new-note-button" @tap="create">＋</button>
    </view>

    <view v-if="notes.length" class="note-list">
      <view
        v-for="note in notes"
        :key="note.id"
        class="note-card surface-card"
        hover-class="note-card--pressed"
        @tap="open(note.id)"
      >
        <view class="note-header">
          <text class="note-title">{{ note.title || t('untitledNote') }}</text>
          <text v-if="note.isPinned" class="pin-indicator">●</text>
        </view>
        <text class="note-preview">{{ note.content || t('noteContentPlaceholder') }}</text>
        <view class="note-footer">
          <text class="note-time">{{ formatDateTime(note.updatedAt) }}</text>
          <view class="note-actions">
            <text class="note-action" @tap.stop="togglePin(note)">
              {{ note.isPinned ? t('unpin') : t('pin') }}
            </text>
            <text class="note-action note-action--danger" @tap.stop="remove(note)">{{ t('delete') }}</text>
          </view>
        </view>
      </view>
    </view>

    <view v-else-if="!loading" class="empty-state surface-card">
      {{ query ? t('noSearchResults') : t('noNotes') }}
    </view>
    <view v-else class="empty-state">{{ t('loading') }}</view>
  </view>
</template>

<style scoped lang="scss">
.notes-toolbar { display: flex; align-items: center; gap: 12px; margin-bottom: 18px; }
.search-box { display: flex; height: 46px; min-width: 0; flex: 1; align-items: center; padding: 0 14px; border: 1px solid rgba(60, 60, 67, 0.12); border-radius: 15px; background: #fff; }
.search-icon { margin-right: 8px; color: #6e6e73; font-size: 22px; }
.search-input { min-width: 0; flex: 1; font-size: 15px; }
.new-note-button { display: flex; width: 46px; height: 46px; flex: 0 0 46px; align-items: center; justify-content: center; margin: 0; padding: 0; border-radius: 15px; color: #fff; background: #007aff; font-size: 27px; font-weight: 300; line-height: 1; }
.note-list { display: flex; flex-direction: column; gap: 12px; }
.note-card { padding: 17px; }
.note-card--pressed { opacity: 0.75; transform: scale(0.99); }
.note-header { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
.note-title { overflow: hidden; font-size: 17px; font-weight: 650; text-overflow: ellipsis; white-space: nowrap; }
.pin-indicator { color: #ff9500; font-size: 10px; }
.note-preview { display: -webkit-box; overflow: hidden; margin-top: 8px; color: #6e6e73; font-size: 14px; line-height: 1.5; -webkit-box-orient: vertical; -webkit-line-clamp: 2; }
.note-footer { display: flex; align-items: center; justify-content: space-between; gap: 10px; margin-top: 14px; }
.note-time { color: #aeaeb2; font-size: 11px; }
.note-actions { display: flex; align-items: center; gap: 14px; }
.note-action { padding: 5px 0; color: #007aff; font-size: 12px; }
.note-action--danger { color: #ff3b30; }
</style>
