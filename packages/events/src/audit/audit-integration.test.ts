import { describe, it, before, after, beforeEach } from 'node:test';
import assert from 'node:assert';
import { EventDirector } from '../EventDirector.ts';
import { AUDITED_EVENTS, configureAuditIntegration } from './audit-integration.ts';
import {
  OCSF_ACCOUNT_ACTIVITY,
  type AccountChangeInput,
  type ApiActivityInput,
  type AuditLog,
} from './index.ts';
import { runWithAuditContext } from './request-context.ts';

describe('Audit integration', () => {
  const previousEmitAdapter = EventDirector.getEmitAdapter();
  const previousAuditAdapter = EventDirector.getEmitAuditAdapter();
  const subscribers: Record<string, ((data: any) => void)[]> = {};
  let accountChanges: any[] = [];
  let apiActivities: any[] = [];

  const asAdmin = (fn: () => Promise<void>) =>
    runWithAuditContext({ userId: 'admin-id', userName: 'admin', remoteAddress: '10.0.0.1' }, fn);

  before(() => {
    EventDirector.registerEvents([...AUDITED_EVENTS]);
    EventDirector.setEmitAdapter({
      publish: (eventName, data) => subscribers[eventName]?.forEach((callback) => callback(data)),
      subscribe: (eventName, callback) => {
        subscribers[eventName] = [...(subscribers[eventName] || []), callback];
      },
    });
    configureAuditIntegration({
      logAuthentication: async () => '',
      logAccountChange: async (input: AccountChangeInput) => {
        accountChanges.push(input);
        return '';
      },
      logApiActivity: async (input: ApiActivityInput) => {
        apiActivities.push(input);
        return '';
      },
    } as unknown as AuditLog);
  });

  beforeEach(() => {
    accountChanges = [];
    apiActivities = [];
  });

  after(() => {
    EventDirector.setEmitAdapter(previousEmitAdapter);
    EventDirector.setEmitAuditAdapter(previousAuditAdapter);
  });

  it('records the events emitted on this instance, not the ones the transport delivers', async () => {
    await asAdmin(() =>
      EventDirector.emit('ORDER_CONFIRMED', { order: { _id: 'order-id', userId: 'admin-id' } }),
    );
    subscribers.ORDER_CONFIRMED?.forEach((callback) =>
      callback({ payload: { order: { _id: 'order-of-another-instance', userId: 'customer-id' } } }),
    );

    assert.deepStrictEqual(
      apiActivities.map(({ message, actorUserId }) => ({ message, actorUserId })),
      [{ message: 'Order confirmed: order-id', actorUserId: 'admin-id' }],
    );
  });

  it('logs the mail an account action requests for the user it names, done by the request user', async () => {
    await asAdmin(async () => {
      await EventDirector.emit('USER_ACCOUNT_ACTION', { action: 'verify-email', userId: 'target-id' });
      await EventDirector.emit('USER_ACCOUNT_ACTION', { action: 'enroll-account', userId: 'target-id' });
    });

    const [verification, enrollment] = accountChanges;
    assert.partialDeepStrictEqual(verification, {
      activity: OCSF_ACCOUNT_ACTIVITY.OTHER,
      activityName: 'verify-email',
      message: 'Verification email requested',
      userId: 'target-id',
      userName: undefined,
      actorUserId: 'admin-id',
      actorUserName: 'admin',
    });
    assert.partialDeepStrictEqual(enrollment, {
      activity: OCSF_ACCOUNT_ACTIVITY.OTHER,
      activityName: 'enroll-account',
      message: 'Enrollment email requested',
    });
  });

  it('names the request user only for its own account', async () => {
    await asAdmin(async () => {
      await EventDirector.emit('USER_ACCOUNT_ACTION', { action: 'verify-email', userId: 'admin-id' });
      await EventDirector.emit('ORDER_CONFIRMED', { order: { _id: 'order-id', userId: 'customer-id' } });
      await EventDirector.emit('ORDER_CONFIRMED', { order: { _id: 'order-id', userId: 'admin-id' } });
    });

    assert.partialDeepStrictEqual(accountChanges[0], { userId: 'admin-id', userName: 'admin' });
    assert.deepStrictEqual(
      apiActivities.map(({ userId, userName }) => ({ userId, userName })),
      [
        { userId: 'customer-id', userName: undefined },
        { userId: 'admin-id', userName: 'admin' },
      ],
    );
  });
});
