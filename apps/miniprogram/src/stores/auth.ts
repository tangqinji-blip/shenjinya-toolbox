import type { AuthProvider, UserDto } from '@toolbox/contracts';
import { AUTH_PROVIDER } from '@toolbox/contracts';
import { defineStore } from 'pinia';
import { ref } from 'vue';
import { getStoredToken, registerReloginHandler, setStoredToken } from '@/api/client';
import { getMe, login as loginRequest } from '@/api/toolbox';
import { USE_MOCK_LOGIN } from '@/config/env';

export const useAuthStore = defineStore('auth', () => {
  const token = ref(getStoredToken());
  const user = ref<UserDto | null>(null);
  const loggingIn = ref(false);
  let loginPromise: Promise<void> | null = null;

  const obtainLoginCode = async (): Promise<{
    provider: AuthProvider;
    code: string;
  }> => {
    if (USE_MOCK_LOGIN) {
      return {
        provider: AUTH_PROVIDER.MOCK,
        code: uni.getStorageSync('toolbox.mockCode') || 'local-user',
      };
    }

    // #ifdef MP-WEIXIN
    const miniResult = (await uni.login({ provider: 'weixin' })) as { code?: string };
    const miniCode = miniResult.code;
    if (!miniCode) throw new Error('Wechat mini program login returned no code');
    return { provider: AUTH_PROVIDER.WECHAT_MINIPROGRAM, code: miniCode };
    // #endif

    // #ifdef APP-PLUS
    const appResult = (await uni.login({
      provider: 'weixin',
      onlyAuthorize: true,
    } as UniApp.LoginOptions)) as { code?: string };
    const appCode = appResult.code;
    if (!appCode) throw new Error('Wechat app login returned no code');
    return { provider: AUTH_PROVIDER.WECHAT_APP, code: appCode as string };
    // #endif

    throw new Error('Wechat login is unavailable on this platform');
  };

  const login = (): Promise<void> => {
    if (loginPromise) return loginPromise;
    loggingIn.value = true;
    loginPromise = obtainLoginCode()
      .then((input) => loginRequest(input.provider, input.code))
      .then((result) => {
        token.value = result.accessToken;
        user.value = result.user;
        setStoredToken(result.accessToken);
      })
      .finally(() => {
        loggingIn.value = false;
        loginPromise = null;
      });
    return loginPromise;
  };

  const ensureLogin = async (): Promise<void> => {
    if (!token.value) await login();
  };

  const refresh = async (): Promise<void> => {
    await ensureLogin();
    user.value = await getMe();
  };

  const setUser = (value: UserDto): void => {
    user.value = value;
  };

  registerReloginHandler(login);
  return { token, user, loggingIn, login, ensureLogin, refresh, setUser };
});
