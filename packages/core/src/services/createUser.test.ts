import { describe, it, mock } from 'node:test';
import assert from 'node:assert';
import { createUserService } from './createUser.ts';

const createModules = () => {
  const user = { _id: 'user-id', emails: [{ address: 'user@example.com' }] };
  const users = {
    createUser: mock.fn(async () => 'user-id'),
    findUserById: mock.fn(async () => user),
    findUserByEmail: mock.fn(async () => user),
    updateHeartbeat: mock.fn(async (userId, lastLogin) => ({ ...user, lastLogin })),
    createResetToken: mock.fn(async (userId, address, isEnrollment) => ({
      action: isEnrollment ? 'enroll-account' : 'reset-password',
      userId,
      address,
      token: 'TOKEN',
    })),
    createVerificationToken: mock.fn(async (userId, address) => ({
      action: 'verify-email',
      userId,
      address,
      token: 'TOKEN',
    })),
  };
  return { modules: { users } as any, users };
};

const mailedActions = (users: ReturnType<typeof createModules>['users']) => [
  ...users.createResetToken.mock.calls.map(({ arguments: [, , isEnrollment] }) =>
    isEnrollment ? 'enroll-account' : 'reset-password',
  ),
  ...users.createVerificationToken.mock.calls.map(() => 'verify-email'),
];

describe('createUserService', () => {
  it('mails the enrollment link to a user without a login and the verification link to the others', async () => {
    const cases: [Record<string, any>, Record<string, any>, string[]][] = [
      [{ password: null }, {}, ['enroll-account']],
      [{ password: 'password' }, {}, ['verify-email']],
      [{ password: null, webAuthnPublicKeyCredentials: {} }, {}, ['verify-email']],
      [{ password: null }, { skipPasswordEnrollment: true }, []],
      [{ password: 'password' }, { skipPasswordEnrollment: true }, ['verify-email']],
      [{ password: null }, { skipMessaging: true }, []],
    ];
    for (const [userData, options, expected] of cases) {
      const { modules, users } = createModules();
      await createUserService.call(modules, { email: 'user@example.com', ...userData }, options);
      assert.deepStrictEqual(mailedActions(users), expected, JSON.stringify({ userData, options }));
    }
  });

  it('records the last login and returns the user', async () => {
    const { modules, users } = createModules();
    const lastLogin = { remoteAddress: '127.0.0.1' };

    const user = await createUserService.call(
      modules,
      { email: 'user@example.com', password: 'password' },
      { skipMessaging: true, lastLogin },
    );

    assert.deepStrictEqual(users.updateHeartbeat.mock.calls[0].arguments, ['user-id', lastLogin]);
    assert.deepStrictEqual(user.lastLogin, lastLogin);
  });
});
