import {
  Injectable,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import {
  AUTH_PROVIDER,
  type AuthProvider,
  type LoginResponseDto,
} from '@toolbox/contracts';
import { PrismaService } from '../prisma/prisma.service';

interface WechatIdentity {
  openId: string;
  unionId: string | null;
}

interface WechatResponse {
  openid?: string;
  unionid?: string;
  errcode?: number;
}

@Injectable()
export class AuthService {
  constructor(
    private readonly config: ConfigService,
    private readonly jwt: JwtService,
    private readonly prisma: PrismaService,
  ) {}

  async login(provider: AuthProvider, code: string): Promise<LoginResponseDto> {
    const identity = await this.exchange(provider, code);
    const providerField =
      provider === AUTH_PROVIDER.WECHAT_APP
        ? 'appWechatOpenId'
        : 'miniProgramOpenId';
    const user = await this.prisma.user.findFirst({
      where: {
        OR: [
          ...(identity.unionId ? [{ unionId: identity.unionId }] : []),
          { [providerField]: identity.openId },
        ],
      },
    });

    const persisted = user
      ? await this.prisma.user.update({
          where: { id: user.id },
          data: {
            ...(identity.unionId && !user.unionId
              ? { unionId: identity.unionId }
              : {}),
            [providerField]: identity.openId,
          },
        })
      : await this.prisma.user.create({
          data: {
            unionId: identity.unionId,
            [providerField]: identity.openId,
            nickname: `用户${identity.openId.slice(-4)}`,
          },
        });

    const accessToken = await this.jwt.signAsync({ sub: persisted.id });
    return {
      accessToken,
      user: {
        id: persisted.id,
        nickname: persisted.nickname,
        avatarUrl: persisted.avatarUrl,
      },
    };
  }

  private async exchange(
    provider: AuthProvider,
    code: string,
  ): Promise<WechatIdentity> {
    if (provider === AUTH_PROVIDER.MOCK) {
      if (this.config.get('WECHAT_MOCK_LOGIN') !== 'true') {
        throw new UnauthorizedException('Mock login is disabled');
      }
      return { openId: `mock-${code}`.slice(0, 128), unionId: null };
    }

    const isApp = provider === AUTH_PROVIDER.WECHAT_APP;
    const appId = this.config.get<string>(
      isApp ? 'WECHAT_APP_ID' : 'WECHAT_MINIPROGRAM_APP_ID',
    );
    const secret = this.config.get<string>(
      isApp ? 'WECHAT_APP_SECRET' : 'WECHAT_MINIPROGRAM_APP_SECRET',
    );
    if (!appId || !secret) {
      throw new ServiceUnavailableException('Wechat login is not configured');
    }

    const url = new URL(
      isApp
        ? 'https://api.weixin.qq.com/sns/oauth2/access_token'
        : 'https://api.weixin.qq.com/sns/jscode2session',
    );
    url.searchParams.set('appid', appId);
    url.searchParams.set('secret', secret);
    if (isApp) {
      url.searchParams.set('code', code);
      url.searchParams.set('grant_type', 'authorization_code');
    } else {
      url.searchParams.set('js_code', code);
      url.searchParams.set('grant_type', 'authorization_code');
    }

    try {
      const response = await fetch(url, {
        signal: AbortSignal.timeout(
          this.config.get<number>('WECHAT_API_TIMEOUT_MS', 8_000),
        ),
      });
      const body = (await response.json()) as WechatResponse;
      if (!response.ok || !body.openid) {
        throw new Error(`Wechat error ${body.errcode ?? response.status}`);
      }
      return { openId: body.openid, unionId: body.unionid ?? null };
    } catch {
      throw new ServiceUnavailableException('Wechat login request failed');
    }
  }
}
