import {
  setupDatabase,
  createLoggedInGraphqlFetch,
  createAnonymousGraphqlFetch,
  disconnect,
} from './helpers.js';
import { User, Admin, Guest, USER_TOKEN, ADMIN_TOKEN } from './seeds/users.js';
import assert from 'node:assert';
import test from 'node:test';

let db;
let graphqlFetch;
let adminGraphqlFetch;
let anonymousGraphqlFetch;

test.describe('Auth for logged in users', () => {
  test.before(async () => {
    [db] = await setupDatabase();
    graphqlFetch = createLoggedInGraphqlFetch(USER_TOKEN);
    adminGraphqlFetch = createLoggedInGraphqlFetch(ADMIN_TOKEN);
    anonymousGraphqlFetch = createAnonymousGraphqlFetch();
  });

  test.after(async () => {
    await disconnect();
  });

  test.describe('Query.me', () => {
    test('returns currently logged in user', async () => {
      const { data: { me } = {} } = await graphqlFetch({
        query: /* GraphQL */ `
          query {
            me {
              _id
              name
              profile {
                gender
              }
            }
          }
        `,
      });
      assert.partialDeepStrictEqual(me, {
        _id: User._id,
        profile: {
          gender: 'm',
        },
      });
    });
  });

  test.describe('Query.user', () => {
    test('returns currently logged in user when no userId provided', async () => {
      const { data: { user } = {} } = await graphqlFetch({
        query: /* GraphQL */ `
          query {
            user {
              _id
              name
            }
          }
        `,
      });
      assert.partialDeepStrictEqual(user, {
        _id: User._id,
      });
    });

    test('does not allow a user to just retrieve data of other users', async () => {
      const { errors } = await graphqlFetch({
        query: /* GraphQL */ `
          query ($userId: ID) {
            user(userId: $userId) {
              _id
            }
          }
        `,
        variables: {
          userId: Admin._id,
        },
      });
      assert.strictEqual(errors[0].extensions?.code, 'NoPermissionError');
    });

    test('returns actions allowed for the viewer on themselves', async () => {
      const { data: { user } = {} } = await graphqlFetch({
        query: /* GraphQL */ `
          query {
            user {
              viewerAllowedActions
            }
          }
        `,
      });

      assert.ok(user.viewerAllowedActions.includes('updateUser'));
      assert.ok(user.viewerAllowedActions.includes('logoutAllSessions'));
      assert.ok(user.viewerAllowedActions.includes('uploadUserAvatar'));
      assert.ok(user.viewerAllowedActions.includes('viewUserPrivateInfos'));
      assert.ok(!user.viewerAllowedActions.includes('manageUsers'));
    });

    test('distinguishes update and session permissions for another user', async () => {
      const Users = db.collection('users');

      await Users.updateOne({ _id: User._id }, { $set: { roles: ['userManager'] } });
      try {
        const { data: { user } = {} } = await graphqlFetch({
          query: /* GraphQL */ `
            query ViewerAllowedActions($userId: ID!) {
              user(userId: $userId) {
                viewerAllowedActions
              }
            }
          `,
          variables: { userId: Guest._id },
        });

        assert.ok(user.viewerAllowedActions.includes('updateUser'));
        assert.ok(!user.viewerAllowedActions.includes('removeUser'));
        assert.ok(!user.viewerAllowedActions.includes('logoutAllSessions'));

        const { errors } = await graphqlFetch({
          query: /* GraphQL */ `
            query ViewerAllowedActions($userId: ID!) {
              user(userId: $userId) {
                viewerAllowedActions
              }
            }
          `,
          variables: { userId: Admin._id },
        });

        assert.strictEqual(errors[0]?.extensions?.code, 'NoPermissionError');
      } finally {
        await Users.updateOne({ _id: User._id }, { $set: { roles: [] } });
      }

      await Users.updateOne({ _id: User._id }, { $set: { roles: ['sessionManager'] } });
      try {
        const { data: { user } = {} } = await graphqlFetch({
          query: /* GraphQL */ `
            query ViewerAllowedActions($userId: ID!) {
              user(userId: $userId) {
                viewerAllowedActions
              }
            }
          `,
          variables: { userId: Guest._id },
        });

        assert.ok(user.viewerAllowedActions.includes('logoutAllSessions'));
        assert.ok(!user.viewerAllowedActions.includes('updateUser'));
        assert.ok(!user.viewerAllowedActions.includes('removeUser'));
      } finally {
        await Users.updateOne({ _id: User._id }, { $set: { roles: [] } });
      }
    });

    test('uses dedicated permissions for another user roles and tokens', async () => {
      const Users = db.collection('users');
      await Users.updateOne({ _id: User._id }, { $set: { roles: ['userDataViewer'] } });

      try {
        const { data: { user } = {}, errors } = await graphqlFetch({
          query: /* GraphQL */ `
            query UserData($userId: ID!) {
              user(userId: $userId) {
                roles
                allowedActions
                tokens {
                  _id
                }
                viewerAllowedActions
              }
            }
          `,
          variables: { userId: Admin._id },
        });

        assert.strictEqual(errors, undefined);
        assert.deepStrictEqual(user.roles, ['admin']);
        assert.ok(user.allowedActions.includes('manageUsers'));
        assert.ok(user.tokens.length > 0);
        assert.ok(user.viewerAllowedActions.includes('viewUserRoles'));
        assert.ok(user.viewerAllowedActions.includes('viewUserTokens'));
        assert.ok(!user.viewerAllowedActions.includes('viewUserPrivateInfos'));
      } finally {
        await Users.updateOne({ _id: User._id }, { $set: { roles: [] } });
      }
    });
  });

  test.describe('Mutation.changePassword', () => {
    test('change own password as user', async () => {
      const { data: { changePassword } = {} } = await graphqlFetch({
        query: /* GraphQL */ `
          mutation {
            changePassword(oldPassword: "password", newPassword: "password") {
              success
            }
          }
        `,
      });
      assert.deepStrictEqual(changePassword, {
        success: true,
      });
    });
  });

  test.describe('Mutation.sendVerificationEmail', () => {
    test('send verification e-mail', async () => {
      const { data: { sendVerificationEmail } = {} } = await graphqlFetch({
        query: /* GraphQL */ `
          mutation {
            sendVerificationEmail(email: "user@unchained.local") {
              success
            }
          }
        `,
      });
      assert.deepStrictEqual(sendVerificationEmail, {
        success: true,
      });
    });

    test('cannot send a verification e-mail to an e-mail not owned by the logged in user', async () => {
      const { data: { sendVerificationEmail } = {} } = await graphqlFetch({
        query: /* GraphQL */ `
          mutation {
            sendVerificationEmail(email: "admin@unchained.local") {
              success
            }
          }
        `,
      });
      assert.strictEqual(sendVerificationEmail, null);
    });
  });

  test.describe('Mutation.verifyEmail', () => {
    const seedUserThatMustVerify = async (userId) => {
      const userCopy = {
        ...User,
        username: `${User.username}${Math.random()}`,
      };
      delete userCopy._id;
      await db.collection('users').findOneAndUpdate(
        { _id: userId },
        {
          $setOnInsert: {
            ...userCopy,
            emails: [
              {
                address: `${userId}@unchained.local`,
                verified: false,
              },
            ],
          },
        },
        {
          upsert: true,
        },
      );
    };

    const sendVerificationEmailAs = (email) =>
      adminGraphqlFetch({
        query: /* GraphQL */ `
          mutation sendVerificationEmail($email: String!) {
            sendVerificationEmail(email: $email) {
              success
            }
          }
        `,
        variables: { email },
      });

    test.before(async () => {
      await seedUserThatMustVerify('userthatmustverifyemail');
      await seedUserThatMustVerify('userthatmustverifyemail2');
    });

    test('create a verification token', async () => {
      const { data: { sendVerificationEmail } = {} } = await sendVerificationEmailAs(
        'userthatmustverifyemail@unchained.local',
      );
      assert.deepStrictEqual(sendVerificationEmail, {
        success: true,
      });
    });

    const findVerificationToken = async (userId) => {
      for (let attempt = 0; attempt < 100; attempt++) {
        const event = await db.collection('events').findOne({
          'payload.userId': userId,
          'payload.action': 'verify-email',
        });
        if (event) return event.payload.token;
        await new Promise((resolve) => setTimeout(resolve, 25));
      }
      throw new Error(`No verify-email event persisted for ${userId}`);
    };

    test('does not hand the session of another logged-in user to the token owner', async () => {
      await sendVerificationEmailAs('userthatmustverifyemail2@unchained.local');
      const token = await findVerificationToken('userthatmustverifyemail2');

      const { data, errors } = await graphqlFetch({
        query: /* GraphQL */ `
          mutation verifyEmail($token: String!) {
            verifyEmail(token: $token) {
              _id
              user {
                _id
              }
            }
          }
        `,
        variables: { token },
      });

      assert.strictEqual(errors, undefined, JSON.stringify(errors));
      assert.strictEqual(data.verifyEmail, null);

      const { data: { me } = {} } = await graphqlFetch({
        query: /* GraphQL */ `
          query {
            me {
              _id
            }
          }
        `,
      });
      assert.strictEqual(me._id, 'user');

      const donatedCart = await db
        .collection('orders')
        .countDocuments({ userId: 'userthatmustverifyemail2' });
      assert.strictEqual(donatedCart, 0);
    });

    test('verifies the e-mail of user', async () => {
      const token = await findVerificationToken('userthatmustverifyemail');

      const { data: { verifyEmail } = {} } = await anonymousGraphqlFetch({
        query: /* GraphQL */ `
          mutation verifyEmail($token: String!) {
            verifyEmail(token: $token) {
              _id
              user {
                _id
              }
            }
          }
        `,
        variables: {
          token,
        },
      });
      assert.partialDeepStrictEqual(verifyEmail, {
        user: {
          _id: 'userthatmustverifyemail',
        },
      });
    });

    test('e-mail is tagged as verified', async () => {
      // Reset the password with that token
      const Users = db.collection('users');
      const user = await Users.findOne({
        _id: 'userthatmustverifyemail',
      });

      assert.strictEqual(user.emails[0].verified, true);
    });

    test('a removed address takes its verification token with it', async () => {
      await seedUserThatMustVerify('userthatremovesemail');
      await sendVerificationEmailAs('userthatremovesemail@unchained.local');
      const token = await findVerificationToken('userthatremovesemail');

      const { errors: removeErrors } = await adminGraphqlFetch({
        query: /* GraphQL */ `
          mutation removeEmail($email: String!, $userId: ID) {
            removeEmail(email: $email, userId: $userId) {
              _id
            }
          }
        `,
        variables: { email: 'userthatremovesemail@unchained.local', userId: 'userthatremovesemail' },
      });
      assert.strictEqual(removeErrors, undefined, JSON.stringify(removeErrors));

      const { data, errors } = await anonymousGraphqlFetch({
        query: /* GraphQL */ `
          mutation verifyEmail($token: String!) {
            verifyEmail(token: $token) {
              _id
            }
          }
        `,
        variables: { token },
      });
      assert.strictEqual(data?.verifyEmail ?? null, null);
      assert.strictEqual(errors?.[0]?.extensions?.code, 'InvalidEmailVerificationTokenError');
    });
  });

  test.describe('Mutation.setUsername for normal user should', () => {
    test('return NoPermissionError', async () => {
      const { errors } = await graphqlFetch({
        query: /* GraphQL */ `
          mutation setUsername($username: String!, $userId: ID!) {
            setUsername(username: $username, userId: $userId) {
              _id
            }
          }
        `,
        variables: {
          userId: Admin._id,
          username: 'admin-updated',
        },
      });
      assert.strictEqual(errors[0]?.extensions?.code, 'NoPermissionError');
    });
  });

  test.describe('Mutation.logout', () => {
    test('log out userthatlogsout', async () => {
      const Users = db.collection('users');
      await Users.findOrInsertOne({
        ...User,
        _id: 'userthatlogsout',
        username: 'userthatlogsout',
        emails: [
          {
            address: 'userthatlogsout@unchained.local',
            verified: true,
          },
        ],
        services: {
          ...User.services,
          resume: {
            loginTokens: [
              {
                when: new Date(),
                hashedToken: 'dF4ilYpWpsSvkb7hdZKqsiYa207t2HI+C+HJcowykZk=',
              },
            ],
          },
        },
      });
      const { data: { logout } = {} } = await graphqlFetch({
        query: /* GraphQL */ `
          mutation logout {
            logout {
              success
            }
          }
        `,
      });
      assert.deepStrictEqual(logout, {
        success: true,
      });
      const user = await Users.findOne({
        _id: 'userthatlogsout',
      });
      const {
        services: {
          resume: { loginTokens },
        },
      } = user;
      assert.strictEqual(loginTokens.length, 1);
    });

    test('log out userthatlogsout without explicit token', async () => {
      const Users = db.collection('users');
      await Users.findOrInsertOne({
        ...User,
        _id: 'userthatlogsout',
        username: 'userthatlogsout',
        emails: [
          {
            address: 'userthatlogsout@unchained.local',
            verified: true,
          },
        ],
        services: {
          ...User.services,
          resume: {
            loginTokens: [
              {
                when: new Date(),
                hashedToken: 'dF4ilYpWpsSvkb7hdZKqsiYa207t2HI+C+HJcowykZk=',
              },
            ],
          },
        },
      });
      const { data: { logout } = {} } = await graphqlFetch({
        query: /* GraphQL */ `
          mutation logout {
            logout {
              success
            }
          }
        `,
        variables: {
          token: 'FWhglvqdNkNX80jZMJ61FvDUkKzCsESVfbui9H8Fg27',
        },
      });
      assert.deepStrictEqual(logout, {
        success: true,
      });
      const user = await Users.findOne({
        _id: 'userthatlogsout',
      });
      const {
        services: {
          resume: { loginTokens },
        },
      } = user;
      assert.strictEqual(loginTokens.length, 1);
    });
  });
});
