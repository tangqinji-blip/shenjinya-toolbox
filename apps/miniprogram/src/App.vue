<script setup lang="ts">
import { onLaunch, onShow } from '@dcloudio/uni-app';
import { syncTabBarLabels } from '@/i18n';

onLaunch(syncTabBarLabels);
onShow(syncTabBarLabels);
</script>

<style lang="scss">
@use '@/styles.scss' as *;
</style>
