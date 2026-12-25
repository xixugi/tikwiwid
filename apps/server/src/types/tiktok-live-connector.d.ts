declare module 'tiktok-live-connector' {
  import { EventEmitter } from 'events';

  export interface TikTokLiveConnectionConfig {
    processInitialData?: boolean;
    uniqueId: string;
    sessionId?: string;
    requestHeaders?: Record<string, string>;
    clientName?: string;
    clientVersion?: string;
  }

  export interface TikTokMemberData {
    userId: string;
    nickname: string;
    uniqueId: string;
    profilePictureUrl?: string;
    isFollower?: boolean;
    isModerator?: boolean;
    isNewUser?: boolean;
  }

  export interface TikTokChatData {
    userId: string;
    nickname: string;
    uniqueId: string;
    comment: string;
    profilePictureUrl?: string;
    isModerator?: boolean;
  }

  export interface TikTokLikeData {
    userId: string;
    nickname: string;
    uniqueId: string;
    likeCount?: number;
    totalLikeCount?: number;
  }

  export interface TikTokGiftData {
    userId: string;
    nickname: string;
    uniqueId: string;
    giftId: number;
    giftName: string;
    giftCount?: number;
    giftType?: number;
    diamondCost?: number;
    isStreakGift?: boolean;
    streakId?: string;
  }

  export interface TikTokFollowData {
    userId: string;
    nickname: string;
    uniqueId: string;
    profilePictureUrl?: string;
  }

  export interface TikTokShareData {
    userId: string;
    nickname: string;
    uniqueId: string;
  }

  // Alias the actual library class (WebcastPushConnection) with a friendly name
  export class TikTokLiveConnection extends EventEmitter {
    constructor(uniqueId: string, options?: Omit<TikTokLiveConnectionConfig,'uniqueId'>);
    connect(): Promise<{roomId: string}>;
    disconnect(): void;

    on(event: 'member', listener: (data: TikTokMemberData) => void): this;
    on(event: 'chat', listener: (data: TikTokChatData) => void): this;
    on(event: 'like', listener: (data: TikTokLikeData) => void): this;
    on(event: 'gift', listener: (data: TikTokGiftData) => void): this;
    on(event: 'follow', listener: (data: TikTokFollowData) => void): this;
    on(event: 'share', listener: (data: TikTokShareData) => void): this;
    on(event: 'error', listener: (error: Error) => void): this;
    on(event: 'disconnected', listener: () => void): this;
    on(event: string, listener: (...args: any[]) => void): this;

    once(event: 'member', listener: (data: TikTokMemberData) => void): this;
    once(event: 'chat', listener: (data: TikTokChatData) => void): this;
    once(event: 'like', listener: (data: TikTokLikeData) => void): this;
    once(event: 'gift', listener: (data: TikTokGiftData) => void): this;
    once(event: 'follow', listener: (data: TikTokFollowData) => void): this;
    once(event: 'share', listener: (data: TikTokShareData) => void): this;
    once(event: 'error', listener: (error: Error) => void): this;
    once(event: 'disconnect', listener: () => void): this;
    once(event: string, listener: (...args: any[]) => void): this;

    off(event: string, listener: (...args: any[]) => void): this;
    removeAllListeners(event?: string): this;
  }

  // Re-export the actual library exports
  export const WebcastPushConnection: typeof TikTokLiveConnection;
}
