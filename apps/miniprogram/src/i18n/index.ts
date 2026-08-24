import { zhCN, type MessageKey } from './zh-CN';

export const t = (key: MessageKey): string => zhCN[key];

export const syncTabBarLabels = (): void => {
  [t('toolbox'), t('profile')].forEach((text, index) => {
    uni.setTabBarItem({ index, text, fail: () => undefined });
  });
};
