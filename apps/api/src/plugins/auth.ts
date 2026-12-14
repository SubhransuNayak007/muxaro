/**
 * MUXARO Media Processing Platform - Authentication & Quota Resolution Plugin
 *
 * Implements user session resolution, tier entitlements (guest, free_account, pro),
 * guest IP hashing, and rolling daily usage / concurrency quotas.
 */

import type { FastifyPluginAsync, FastifyRequest } from 'fastify';
import fp from 'fastify-plugin';
import { getDb, users, dailyUsageLedger, mediaJobs, eq, and, sql, inArray } from '@muxaro/db';
import { resolveRequestAuth } from '../middleware/auth.middleware.js';
import {
  USER_TIERS,
  TIER_CONFIGS,
  type UserTier,
  type TierLimits,
  MuxaroError,
} from '@muxaro/shared';
import { hashIp } from './rate-limiter.js';

export interface UserSessionPayload {
  id: string;
  email: string | null;
  tier: UserTier;
  displayName: string | null;
}

export interface UserQuotaState {
  remainingJobsToday: number;
  concurrentActiveJobs: number;
  maxUploadSizeBytes: number;
  dailyJobLimit: number;
  maxConcurrentJobs: number;
}

declare module 'fastify' {
  interface FastifyRequest {
    user: UserSessionPayload | null;
    tier: UserTier;
    subjectKey: string;
    guestIpHash: string;
    tierLimits: TierLimits;
    quota: UserQuotaState;
  }
}

const authPluginCallback: FastifyPluginAsync = async (fastify) => {
  const db = getDb();

  fastify.addHook('onRequest', async (request: FastifyRequest, reply) => {
    // Identity is accepted only from a live, unexpired server-side session.
    // Never trust caller-supplied x-user-id values or user IDs as bearer tokens.
    const auth = resolveRequestAuth(request, reply);
    const guestIpHash = hashIp(auth.guestId);
    request.guestIpHash = guestIpHash;

    let resolvedUser: UserSessionPayload | null = null;

    // Map validated account sessions to the media database's tier row.
    if (auth.authenticated && auth.user) {
      try {
        const [foundUser] = await db
          .select()
          .from(users)
          .where(eq(users.id, auth.user.id))
          .limit(1);

        if (foundUser) {
          const tier = (USER_TIERS.includes(foundUser.tier as UserTier)
            ? foundUser.tier
            : 'free_account') as UserTier;

          resolvedUser = {
            id: foundUser.id,
            email: foundUser.email,
            tier,
            displayName: foundUser.displayName,
          };
        }
      } catch {
        // Fail closed to the guest tier if the media account row is absent.
      }
    }

    // 3. Populate request context
    if (resolvedUser) {
      request.user = resolvedUser;
      request.tier = resolvedUser.tier;
      request.subjectKey = `user:${resolvedUser.id}`;
    } else {
      request.user = null;
      request.tier = 'guest';
      request.subjectKey = `guest:${guestIpHash}`;
    }

    const limits = TIER_CONFIGS[request.tier] || TIER_CONFIGS.guest;
    request.tierLimits = limits;

    // 4. Resolve daily usage & concurrency quotas
    let usedJobsToday = 0;
    let concurrentActiveJobs = 0;

    try {
      // Daily ledger lookup
      const todayStr = new Date().toISOString().split('T')[0];
      const [ledgerRow] = await db
        .select()
        .from(dailyUsageLedger)
        .where(
          and(
            eq(dailyUsageLedger.subjectKey, request.subjectKey),
            sql`${dailyUsageLedger.usageDate} = ${todayStr}::date`
          )
        )
        .limit(1);

      if (ledgerRow) {
        usedJobsToday = ledgerRow.jobsCount || 0;
      }

      // Active concurrency lookup
      const activeCondition = resolvedUser
        ? and(
            eq(mediaJobs.userId, resolvedUser.id),
            inArray(mediaJobs.status, ['pending', 'queued', 'processing'])
          )
        : and(
            eq(mediaJobs.guestIpHash, guestIpHash),
            inArray(mediaJobs.status, ['pending', 'queued', 'processing'])
          );

      const [activeCountRow] = await db
        .select({ count: sql<number>`count(*)::int` })
        .from(mediaJobs)
        .where(activeCondition);

      concurrentActiveJobs = activeCountRow?.count ?? 0;
    } catch {
      // Database unavailable or tables initializing
      usedJobsToday = 0;
      concurrentActiveJobs = 0;
    }

    request.quota = {
      remainingJobsToday: Math.max(0, limits.dailyJobLimit - usedJobsToday),
      concurrentActiveJobs,
      maxUploadSizeBytes: limits.maxUploadSizeBytes,
      dailyJobLimit: limits.dailyJobLimit,
      maxConcurrentJobs: limits.maxConcurrentJobs,
    };
  });
};

export const authPlugin = fp(authPluginCallback, {
  name: 'muxaro-auth',
});

/**
 * Helper guard ensuring request is from an authenticated user
 */
export function requireAuth(req: FastifyRequest): UserSessionPayload {
  if (!req.user) {
    throw MuxaroError.unauthorized('Authentication required to access this resource');
  }
  return req.user;
}
