import * as bcrypt from 'bcryptjs';
import {
  type ModuleInput,
  type Address,
  type Contact,
  generateDbFilterById,
  buildSortOptions,
  type mongodb,
  generateDbObjectId,
  insensitiveTrimmedRegexOperator,
} from '@unchainedshop/mongodb';
import {
  type User,
  type UserQuery,
  type Email,
  type UserLastLogin,
  type UserProfile,
  UsersCollection,
} from '../db/UsersCollection.ts';
import { emit, registerEvents } from '@unchainedshop/events';
import {
  executeBulkOperation,
  systemLocale,
  SortDirection,
  type SortOption,
  sha256,
  normalizePhoneNumber,
} from '@unchainedshop/utils';
import {
  UserAccountAction,
  type UserRegistrationData,
  userSettings,
  type UserSettingsOptions,
} from '../users-settings.ts';
import { configureUsersWebAuthnModule } from './configureUsersWebAuthnModule.ts';
import { configureUsersLoginCodeModule } from './configureUsersLoginCodeModule.ts';
import * as pbkdf2 from './pbkdf2.ts';
import { verifyWeb3Signature } from '../utils/web3-verification.ts';
import convertUserLocale from '../migrations/20241218092300-convert-locale.ts';
import normalizeProfilePhone from '../migrations/20260625120200-normalize-profile-phone.ts';

const USER_EVENTS = [
  'USER_ACCOUNT_ACTION',
  'USER_CREATE',
  'USER_ADD_ROLES',
  'USER_UPDATE',
  'USER_UPDATE_PROFILE',
  'USER_UPDATE_ROLE',
  'USER_UPDATE_TAGS',
  'USER_UPDATE_AVATAR',
  'USER_UPDATE_GUEST',
  'USER_UPDATE_USERNAME',
  'USER_UPDATE_PASSWORD',
  'USER_UPDATE_HEARTBEAT',
  'USER_UPDATE_BILLING_ADDRESS',
  'USER_UPDATE_LAST_CONTACT',
  'USER_UPDATE_WEB3_ADDRESS',
  'USER_REMOVE',
];

const ADMIN_ROLE = 'admin';

export const removeConfidentialServiceHashes = (rawUser: User): User => {
  const user = { ...rawUser };
  delete user?.services;
  return user;
};

export const buildFindSelector = ({
  includeGuests,
  includeDeleted,
  queryString,
  emailVerified,
  lastLogin,
  tags,
  userIds,
  username,
  usernames,
  emails,
  web3Verified,
}: UserQuery) => {
  const selector: mongodb.Filter<User> = {};
  if (!includeDeleted) selector.deleted = null as any;
  if (!includeGuests) selector.guest = { $ne: true };
  if (userIds) {
    selector._id = { $in: userIds };
  }
  if (username) {
    selector.username = insensitiveTrimmedRegexOperator(username);
  }
  if (usernames?.length) {
    selector.username = {
      $in: usernames.map((u) => insensitiveTrimmedRegexOperator(u).$regex),
    };
  }
  if (emails?.length) {
    selector['emails.address'] = {
      $in: emails.map((e) => insensitiveTrimmedRegexOperator(e).$regex),
    };
  }
  if (emailVerified === true) {
    selector['emails.verified'] = true;
  }
  if (Array.isArray(tags) && tags?.length) {
    selector.tags = { $in: tags };
  }
  if (emailVerified === false) {
    // We need to use $ne here else we'd also find users with many emails where one is
    // unverified
    selector['emails.verified'] = { $ne: true };
  }
  if (web3Verified === true) {
    selector['services.web3.verified'] = true;
  }
  if (lastLogin?.start) {
    selector['lastLogin.timestamp'] = { $exists: true };
  }
  if (lastLogin?.end) {
    selector['lastLogin.timestamp'].$lte = new Date(lastLogin.end);
  }
  if (lastLogin?.start) {
    selector['lastLogin.timestamp'].$gte = new Date(lastLogin.start);
  }
  if (queryString) {
    (selector as any).$text = { $search: queryString };
  }
  return selector;
};

export const configureUsersModule = async (moduleInput: ModuleInput<UserSettingsOptions>) => {
  const { db, options, migrationRepository } = moduleInput;

  // Migration v3 -> v4
  convertUserLocale(migrationRepository);
  normalizeProfilePhone(migrationRepository);

  userSettings.configureSettings(options || {}, db);
  registerEvents(USER_EVENTS);
  const Users = await UsersCollection(db);
  const webAuthn = await configureUsersWebAuthnModule(moduleInput);
  const loginCode = await configureUsersLoginCodeModule(moduleInput);

  const assertAnotherActiveAdminExists = async (userId: string) => {
    const user = await Users.findOne({ _id: userId, deleted: null as any });
    if (!user?.roles?.includes(ADMIN_ROLE)) return;

    const activeAdminCount = await Users.countDocuments(
      { deleted: null as any, roles: ADMIN_ROLE },
      { limit: 2 },
    );
    if (activeAdminCount <= 1)
      throw new Error(
        'At least one active administrator is required. Assign another administrator before removing this account or revoking its admin role.',
        { cause: 'LAST_ADMIN' },
      );
  };

  const updateUserRoles = async (_id: string, roles: string[]) => {
    if (!roles.includes(ADMIN_ROLE)) await assertAnotherActiveAdminExists(_id);
    const user = await Users.findOneAndUpdate(
      generateDbFilterById(_id),
      {
        $set: {
          updated: new Date(),
          roles,
        },
      },
      { returnDocument: 'after' },
    );
    if (!user) return null;
    await emit('USER_UPDATE_ROLE', {
      user: removeConfidentialServiceHashes(user),
    });
    return user;
  };

  const updateUserTags = async (_id: string, tags: string[]) => {
    const user = await Users.findOneAndUpdate(
      generateDbFilterById(_id),
      {
        $set: {
          updated: new Date(),
          tags,
        },
      },
      { returnDocument: 'after' },
    );
    if (!user) return null;
    await emit('USER_UPDATE_TAGS', {
      user: removeConfidentialServiceHashes(user),
    });
    return user;
  };

  return {
    // Queries
    webAuthn,
    loginCode,
    async count(query: UserQuery): Promise<number> {
      const userCount = await Users.countDocuments(buildFindSelector(query));
      return userCount;
    },

    async findUserById(userId: string) {
      if (!userId) return null;
      return Users.findOne(generateDbFilterById(userId), {});
    },

    async findUserByUsername(username: string) {
      if (!username) return null;
      return Users.findOne({ username: insensitiveTrimmedRegexOperator(username) }, {});
    },

    async findUserByEmail(email: string) {
      if (!email) return null;
      return Users.findOne({ 'emails.address': insensitiveTrimmedRegexOperator(email) }, {});
    },

    async findUnverifiedEmailToken(plainToken: string): Promise<{
      userId: string;
      address: string;
      when: Date;
    } | null> {
      if (!plainToken) return null;
      const token = await sha256(plainToken);
      const user = await Users.findOne(
        {
          'services.email.verificationTokens': {
            $elemMatch: {
              token,
              when: { $gt: userSettings.earliestValidTokenDate(UserAccountAction.VERIFY_EMAIL) },
            },
          },
        },
        {},
      );
      if (!user) return null;
      const verificationToken = user.services.email.verificationTokens.find((v) => v.token === token);
      return {
        userId: user._id,
        ...verificationToken,
      };
    },

    async verifyEmail(userId: string, address: string): Promise<void> {
      const updated = await Users.updateOne(
        {
          _id: userId,
          emails: { $elemMatch: { address: insensitiveTrimmedRegexOperator(address), verified: false } },
        },
        {
          $set: {
            'emails.$.verified': true,
          },
          $pull: {
            'services.email.verificationTokens': {
              address: insensitiveTrimmedRegexOperator(address),
            },
          },
        },
      );

      if (updated.modifiedCount > 0) {
        await emit('USER_ACCOUNT_ACTION', {
          action: UserAccountAction.EMAIL_VERIFIED,
          address,
          userId,
        });
      }
    },

    async findResetToken(plainToken: string): Promise<{
      userId: string;
      address: string;
      when: Date;
    } | null> {
      const token = await sha256(plainToken);
      const user = await Users.findOne(
        {
          'services.password.reset': {
            $elemMatch: {
              token,
              when: { $gt: userSettings.earliestValidTokenDate(UserAccountAction.RESET_PASSWORD) },
            },
          },
        },
        {},
      );
      if (!user) return null;
      const resetToken = user.services.password.reset.find((v) => v.token === token);
      return {
        userId: user._id,
        ...resetToken,
      };
    },

    async findUserByToken(plainToken: string) {
      const token = await sha256(plainToken);

      if (token) {
        return Users.findOne({
          'services.token.secret': token,
        });
      }

      return null;
    },

    async findUser(query: UserQuery & { sort?: SortOption[] }, findOptions?: mongodb.FindOptions) {
      const selector = buildFindSelector(query);
      return Users.findOne(selector, findOptions);
    },

    async findUsers({
      limit,
      offset,
      ...query
    }: UserQuery & {
      sort?: SortOption[];
      limit?: number;
      offset?: number;
    }): Promise<User[]> {
      const defaultSort = [{ key: 'created', value: SortDirection.ASC }] as SortOption[];
      const selector = buildFindSelector({ ...query });

      if (query.queryString) {
        return Users.find(selector, {
          skip: offset,
          limit,
          projection: { score: { $meta: 'textScore' } },
          sort: { score: { $meta: 'textScore' } },
        }).toArray();
      }

      return Users.find(selector, {
        skip: offset,
        limit,
        sort: buildSortOptions(query.sort || defaultSort),
      }).toArray();
    },

    async findGuestUserIds({ before }: { before: Date }): Promise<string[]> {
      const users = await Users.find(
        {
          guest: true,
          deleted: null as any,
          // Only guests with no sign of presence since the cutoff. `lastLogin.timestamp`
          // is our activity signal: it is bumped on (re-)login and by the `heartbeat`
          // mutation, and `created` is the floor for guests that never produced one.
          // We deliberately ignore `updated` (and cart `updated`) — both are bumped by
          // background/system writes (billing, contact, address normalisation, and the
          // INVALIDATE_CARTS recalculation sweep) that do not mean the guest was actually
          // present, and would otherwise keep dead guests alive indefinitely. Note:
          // clients that never call `heartbeat` leave `lastLogin.timestamp` frozen at
          // creation, so a long-lived guest session is treated as stale once `created`
          // ages past the cutoff — see CHANGELOG.
          created: { $lte: before },
          $or: [
            { 'lastLogin.timestamp': { $exists: false } },
            { 'lastLogin.timestamp': { $lte: before } },
          ],
        },
        { projection: { _id: 1 } },
      ).toArray();
      return users.map((u) => u._id);
    },

    async findExistingUserIds({ userIds }: { userIds: string[] }): Promise<string[]> {
      if (!userIds.length) return [];
      // Raw existence check by _id, ignoring guest/deleted flags: a soft-deleted user
      // still has a document, so only hard-deleted (absent) ids are treated as missing.
      return Users.distinct('_id', { _id: { $in: userIds } });
    },

    async userExists({ userId }: { userId: string }): Promise<boolean> {
      const userCount = await Users.countDocuments({ _id: userId, deleted: null as any }, { limit: 1 });
      return userCount === 1;
    },

    // Transformations
    primaryEmail(user: User): Email {
      return (user.emails || []).toSorted(
        (left, right) => Number(right.verified) - Number(left.verified),
      )?.[0];
    },

    userLocale(user: User | null): Intl.Locale {
      if (!user?.lastLogin?.locale) return systemLocale;
      try {
        return new Intl.Locale(user.lastLogin.locale);
      } catch {
        return systemLocale;
      }
    },

    // Mutations
    async createUser(
      rawUserData: UserRegistrationData,
      {
        skipMessaging,
        skipPasswordEnrollment,
      }: { skipMessaging?: boolean; skipPasswordEnrollment?: boolean } = {},
    ): Promise<string> {
      const {
        password,
        email,
        username,
        initialPassword,
        roles,
        webAuthnPublicKeyCredentials,
        ...userData
      } = await userSettings.validateNewUser(rawUserData);

      const webAuthnService =
        webAuthnPublicKeyCredentials &&
        (await this.webAuthn.verifyCredentialCreation(username, webAuthnPublicKeyCredentials));

      if (webAuthnPublicKeyCredentials && !webAuthnService) {
        throw new Error('WebAuthn credential verification failed', { cause: 'WEBAUTHN_INVALID' });
      }

      const services: Record<string, any> = {};

      if (email) {
        if (!(await userSettings.validateEmail(email))) {
          throw new Error(`E-Mail address ${email} is invalid`, { cause: 'EMAIL_INVALID' });
        }
      }

      if (password) {
        if (!(await userSettings.validatePassword(password))) {
          throw new Error(`Provided password is invalid`, { cause: 'PASSWORD_INVALID' });
        }
        services.password = await this.hashPassword(password);
      }

      if (webAuthnService) {
        services.webAuthn = [webAuthnService];
      }

      const doc: User = {
        ...userData,
        _id: userData._id || generateDbObjectId(),
        roles: roles || [],
        initialPassword: Boolean(initialPassword),
        services,
        guest: Boolean(userData.guest),
        pushSubscriptions: userData.pushSubscriptions || [],
        emails: email ? [{ address: email, verified: false }] : [],
        created: new Date(),
      };

      if (username) {
        if (!(await userSettings.validateUsername(username))) {
          throw new Error(`Username ${username} is invalid`, { cause: 'USERNAME_INVALID' });
        }
        doc.username = username;
      }

      const { insertedId: userId } = await Users.insertOne(doc);

      try {
        const autoMessagingEnabled = skipMessaging
          ? false
          : userSettings.autoMessagingAfterUserCreation && !!email && !!userId;

        if (autoMessagingEnabled) {
          if (password === undefined) {
            if (!skipPasswordEnrollment && !webAuthnService) {
              await this.sendResetPasswordEmail(userId, email, true);
            }
          } else {
            await this.sendVerificationEmail(userId, email);
          }
        }
      } catch {
        /* */
      }

      const user = (await Users.findOne({ _id: userId }, {})) as User;
      await emit('USER_CREATE', {
        user: removeConfidentialServiceHashes(user),
      });

      return userId;
    },

    async hashPassword(password: string): Promise<{
      pbkdf2: string;
    }> {
      const salt = pbkdf2.generateSalt();
      const hashedPassword = await pbkdf2.getDerivedKey(salt, password);
      return { pbkdf2: `${salt}:${hashedPassword}` };
    },

    async verifyPassword(
      { bcrypt: bcryptHash, pbkdf2: pbkdf2SaltAndHash }: { bcrypt?: string; pbkdf2?: string },
      plainPassword: string,
    ): Promise<boolean> {
      if (bcryptHash) {
        const password = await sha256(plainPassword);
        return bcrypt.compare(password, bcryptHash);
      }
      if (pbkdf2SaltAndHash) {
        const [pbkdf2Salt, pbkdf2Hash] = pbkdf2SaltAndHash.split(':');
        return pbkdf2.compare(plainPassword, pbkdf2Hash, pbkdf2Salt);
      }
      return false;
    },

    async replaceBcryptPasswordHash(userId: string, plainPassword: string): Promise<void> {
      const { pbkdf2: pbkdf2SaltAndHash } = await this.hashPassword(plainPassword);
      await Users.updateOne(
        { _id: userId, 'services.password.bcrypt': { $exists: true } },
        {
          $set: { 'services.password.pbkdf2': pbkdf2SaltAndHash },
          $unset: { 'services.password.bcrypt': 1 },
        },
      );
    },

    async addEmail(userId: string, address: string): Promise<void> {
      if (!(await userSettings.validateEmail(address))) {
        throw new Error(`E-Mail address ${address} is invalid`, { cause: 'EMAIL_INVALID' });
      }
      await this.updateUser(
        { _id: userId, 'emails.address': { $not: insensitiveTrimmedRegexOperator(address) } },
        {
          $push: {
            emails: {
              address: address.trim(),
              verified: false,
            },
          },
        },
      );
    },

    async removeEmail(userId: string, address: string): Promise<void> {
      const updatedUser = await this.updateUser(
        { _id: userId, 'emails.address': insensitiveTrimmedRegexOperator(address) },
        {
          $pull: {
            emails: { address: insensitiveTrimmedRegexOperator(address) },
            'services.email.verificationTokens': { address: insensitiveTrimmedRegexOperator(address) },
            'services.password.reset': { address: insensitiveTrimmedRegexOperator(address) },
          },
        },
      );
      if (updatedUser) await loginCode.voidChallenges({ userId });
    },

    // Web3 Address Management
    async addWeb3Address(userId: string, address: string): Promise<User | null> {
      const user = await Users.findOne(generateDbFilterById(userId), {});
      if (!user) return null;

      const existingEntry = user.services?.web3?.find(
        (service: { address: string }) => service.address.toLowerCase() === address.toLowerCase(),
      );

      if (existingEntry) return user;

      const nonce = crypto.randomUUID();
      const updatedUser = await Users.findOneAndUpdate(
        generateDbFilterById(userId),
        {
          $push: {
            'services.web3': {
              address,
              nonce,
            },
          },
        },
        { returnDocument: 'after' },
      );

      if (!updatedUser) return null;
      await emit('USER_UPDATE_WEB3_ADDRESS', {
        action: 'add',
        address,
        user: removeConfidentialServiceHashes(updatedUser),
      });
      return updatedUser;
    },

    async removeWeb3Address(userId: string, address: string): Promise<User | null> {
      const user = await Users.findOne(generateDbFilterById(userId), {});
      if (!user) return null;

      const existingEntry = user.services?.web3?.find(
        (service: { address: string }) => service.address.toLowerCase() === address.toLowerCase(),
      );

      if (!existingEntry) return null;

      const updatedUser = await Users.findOneAndUpdate(
        generateDbFilterById(userId),
        {
          $pull: {
            'services.web3': { address: existingEntry.address },
          },
        },
        { returnDocument: 'after' },
      );

      if (!updatedUser) return null;
      await emit('USER_UPDATE_WEB3_ADDRESS', {
        action: 'remove',
        address: existingEntry.address,
        user: removeConfidentialServiceHashes(updatedUser),
      });
      return updatedUser;
    },

    findWeb3Address(
      user: User,
      address: string,
    ): { address: string; nonce?: string; verified?: boolean } | null {
      return (
        user.services?.web3?.find(
          (service: { address: string }) => service.address.toLowerCase() === address.toLowerCase(),
        ) || null
      );
    },

    async recordWebAuthnCounter(userId: string, id: string, counter: number) {
      // Counterless authenticators can report zero on every login.
      const allowedCounter = counter === 0 ? 0 : { $lt: counter };
      const result = await Users.updateOne(
        {
          _id: userId,
          'services.webAuthn': {
            $elemMatch: { id, $or: [{ counter: allowedCounter }, { counter: null }] },
          },
        },
        { $set: { 'services.webAuthn.$.counter': counter } },
      );
      return result.matchedCount === 1;
    },

    async addWebAuthnCredential(
      userId: string,
      webAuthnService: { id: string; publicKey: string; created: Date },
    ): Promise<User | null> {
      const updatedUser = await Users.findOneAndUpdate(
        generateDbFilterById(userId),
        {
          $push: {
            'services.webAuthn': webAuthnService,
          },
        },
        { returnDocument: 'after' },
      );
      return updatedUser;
    },

    async removeWebAuthnCredential(userId: string, credentialsId: string): Promise<User | null> {
      const updatedUser = await Users.findOneAndUpdate(
        generateDbFilterById(userId),
        {
          $pull: {
            'services.webAuthn': { id: credentialsId },
          },
        },
        { returnDocument: 'after' },
      );
      return updatedUser;
    },

    async createAccessToken(username: string): Promise<{ user: User; token: string } | null> {
      // Generate a UUIDv4 token with 122 random bits using the platform CSPRNG.
      const plainToken = crypto.randomUUID();
      // SHA-256 is appropriate for high-entropy tokens (OWASP recommendation)
      const secret = await sha256(plainToken);
      const updatedUser = await Users.findOneAndUpdate(
        { username: insensitiveTrimmedRegexOperator(username) },
        {
          $set: {
            'services.token': { secret },
          },
        },
        { returnDocument: 'after' },
      );
      if (!updatedUser) return null;
      // Return plain token to caller - this is the only time it's available
      return { user: updatedUser, token: plainToken };
    },

    async setAccessToken(username: string, plainSecret: string): Promise<User | null> {
      const secret = await sha256(plainSecret);
      const updatedUser = await Users.findOneAndUpdate(
        { username: insensitiveTrimmedRegexOperator(username) },
        {
          $set: {
            'services.token': { secret },
          },
        },
        { returnDocument: 'after' },
      );
      return updatedUser;
    },

    async verifyWeb3SignatureAndUpdate(
      user: User,
      credentials: { address: string; nonce: string },
      signature: `0x${string}`,
    ): Promise<User | null> {
      const isValid = await verifyWeb3Signature(credentials.nonce, signature, credentials.address);
      if (!isValid) return null;

      const web3Services = user.services?.web3?.map(
        (service: { address: string; nonce?: string; verified?: boolean }) => {
          if (service.address.toLowerCase() === credentials.address.toLowerCase()) {
            return {
              ...service,
              nonce: undefined,
              verified: true,
            };
          }
          return service;
        },
      );

      if (!web3Services) return null;

      const updatedUser = await Users.findOneAndUpdate(
        generateDbFilterById(user._id),
        {
          $set: {
            'services.web3': web3Services,
          },
        },
        { returnDocument: 'after' },
      );

      if (!updatedUser) return null;
      await emit('USER_UPDATE_WEB3_ADDRESS', {
        action: 'verify',
        address: credentials.address,
        user: removeConfidentialServiceHashes(updatedUser),
      });
      return updatedUser;
    },

    async sendResetPasswordEmail(userId: string, email: string, isEnrollment?: boolean): Promise<void> {
      const plainToken = crypto.randomUUID();
      const resetToken = {
        token: await sha256(plainToken),
        address: email,
        when: new Date(),
      };

      await Users.updateOne(
        { _id: userId },
        {
          $push: {
            'services.password.reset': resetToken,
          },
        },
      );

      await emit('USER_ACCOUNT_ACTION', {
        action: isEnrollment ? UserAccountAction.ENROLL_ACCOUNT : UserAccountAction.RESET_PASSWORD,
        userId,
        ...resetToken,
        token: plainToken,
      });
    },

    async sendVerificationEmail(userId: string, email: string): Promise<void> {
      const plainToken = crypto.randomUUID();
      const verificationToken = {
        token: await sha256(plainToken),
        address: email,
        when: new Date(),
      };

      await Users.updateOne(
        { _id: userId },
        {
          $push: {
            'services.email.verificationTokens': verificationToken,
          },
        },
      );

      await emit('USER_ACCOUNT_ACTION', {
        action: UserAccountAction.VERIFY_EMAIL,
        userId,
        ...verificationToken,
        token: plainToken,
      });
    },

    addRoles: async (userId: string, roles: string[]) => {
      const selector = generateDbFilterById(userId);
      const user = await Users.findOneAndUpdate(
        selector,
        {
          $addToSet: { roles: { $each: roles } },
        },
        { returnDocument: 'after' },
      );

      if (!user) return null;

      await emit('USER_ADD_ROLES', {
        user: removeConfidentialServiceHashes(user),
      });

      return user;
    },

    async setUsername(userId: string, username: string) {
      if (!(await userSettings.validateUsername(username))) {
        throw new Error(`Username ${username} is invalid`, { cause: 'USERNAME_INVALID' });
      }
      const user = await Users.findOneAndUpdate(
        { _id: userId },
        {
          $set: {
            username: username.trim(),
          },
        },
        { returnDocument: 'after' },
      );
      if (!user) return null;
      await emit('USER_UPDATE_USERNAME', {
        user: removeConfidentialServiceHashes(user),
      });
      return user;
    },

    async setPassword(userId: string, plainPassword: string) {
      if (!(await userSettings.validatePassword(plainPassword))) {
        throw new Error(`Password ***** is invalid`, { cause: 'PASSWORD_INVALID' });
      }
      const password = plainPassword || crypto.randomUUID().split('-').pop();
      const user = await Users.findOneAndUpdate(
        { _id: userId },
        {
          $set: {
            initialPassword: false,
            'services.password': await this.hashPassword(
              password || crypto.randomUUID().split('-').pop(),
            ),
          },
          $inc: { tokenVersion: 1 },
        },
        { returnDocument: 'after' },
      );
      if (!user) return null;
      await emit('USER_UPDATE_PASSWORD', {
        user: removeConfidentialServiceHashes(user),
      });
      return user;
    },

    async resetPassword(token: string, newPassword: string) {
      const resetToken = await this.findResetToken(token);
      if (!resetToken) return null;
      const updatedUser = await this.setPassword(resetToken.userId, newPassword);
      if (updatedUser) {
        // Now invalidate the reset token
        await Users.updateOne(
          {
            _id: resetToken.userId,
          },
          {
            $pull: {
              'services.password.reset': {
                token: resetToken.token,
              },
            },
          },
        );
        await emit('USER_ACCOUNT_ACTION', {
          action: UserAccountAction.PASSWORD_RESETTED,
          userId: updatedUser._id,
        });

        await this.verifyEmail(updatedUser._id, resetToken.address);
      }
      return updatedUser;
    },

    updateAvatar: async (_id: string, fileId: string) => {
      const userFilter = generateDbFilterById(_id);
      const modifier = {
        $set: {
          avatarId: fileId,
          updated: new Date(),
        },
      };

      const user = await Users.findOneAndUpdate(userFilter, modifier, {
        returnDocument: 'after',
      });

      if (!user) return null;
      await emit('USER_UPDATE_AVATAR', {
        user: removeConfidentialServiceHashes(user),
      });
      return user;
    },

    updateGuest: async (user: User, guest: boolean) => {
      const updatedUser = await Users.findOneAndUpdate(
        generateDbFilterById(user._id),
        {
          $set: { guest },
        },
        { returnDocument: 'after' },
      );
      if (!updatedUser) return null;
      await emit('USER_UPDATE_GUEST', {
        user: removeConfidentialServiceHashes({
          ...updatedUser,
          guest,
        }),
      });
      return updatedUser;
    },

    updateHeartbeat: async (userId: string, lastLogin: UserLastLogin) => {
      const user = await Users.findOneAndUpdate(
        generateDbFilterById(userId),
        {
          $set: {
            lastLogin: {
              timestamp: new Date(),
              ...lastLogin,
            },
          },
        },
        {
          returnDocument: 'after',
        },
      );
      if (!user) return null;
      await emit('USER_UPDATE_HEARTBEAT', {
        user: removeConfidentialServiceHashes(user),
      });
      return user;
    },

    markDeleted: async (userId: string) => {
      await assertAnotherActiveAdminExists(userId);

      // Increment token version to invalidate all existing JWT tokens
      await Users.updateOne({ _id: userId }, { $inc: { tokenVersion: 1 } });
      const user = await Users.findOneAndUpdate(
        { _id: userId },
        {
          $set: {
            username: `deleted-${Date.now()}`,
            deleted: new Date(),
            emails: [],
            roles: [],
            services: {},
            pushSubscriptions: [],
            initialPassword: false,
          },
          $unset: {
            profile: 1,
            lastBillingAddress: 1,
            lastContact: 1,
            lastLogin: 1,
            avatarId: 1,
          },
        },
        { returnDocument: 'after' },
      );
      if (!user) return null;

      await emit('USER_REMOVE', {
        user,
      });
      return user;
    },

    deletePermanently: async ({ userId }: { userId: string }) => {
      await assertAnotherActiveAdminExists(userId);
      return Users.findOneAndDelete({ _id: userId });
    },

    updateProfile: async (userId: string, updatedData: { profile?: UserProfile; meta?: any }) => {
      const userFilter = generateDbFilterById(userId);
      const { meta, profile } = updatedData;

      if (!meta && !profile) {
        return Users.findOne(userFilter, {});
      }

      const modifier = { $set: {} };

      let normalizedProfile = profile;
      if (profile?.phoneMobile) {
        let defaultCountry = profile.address?.countryCode;
        if (!defaultCountry) {
          const existing = await Users.findOne(userFilter, {
            projection: { lastBillingAddress: true, profile: true, lastLogin: true },
          });
          defaultCountry =
            existing?.lastBillingAddress?.countryCode ||
            existing?.profile?.address?.countryCode ||
            existing?.lastLogin?.countryCode;
        }
        normalizedProfile = {
          ...profile,
          phoneMobile: normalizePhoneNumber(profile.phoneMobile, defaultCountry) || profile.phoneMobile,
        };
      }

      if (normalizedProfile) {
        modifier.$set = Object.keys(normalizedProfile).reduce((acc, profileKey) => {
          return {
            ...acc,
            [`profile.${profileKey}`]: normalizedProfile[profileKey],
          };
        }, {});
      }

      if (meta) {
        // eslint-disable-next-line
        // @ts-ignore
        modifier.$set.meta = meta;
      }

      const user = await Users.findOneAndUpdate(userFilter, modifier, {
        returnDocument: 'after',
      });

      if (!user) return null;
      await emit('USER_UPDATE_PROFILE', {
        user: removeConfidentialServiceHashes(user),
      });
      return user;
    },

    updateLastBillingAddress: async (_id: string, lastBillingAddress: Address) => {
      const userFilter = generateDbFilterById(_id);
      const user = await Users.findOne(userFilter, {});
      if (!user) return null;
      if (!lastBillingAddress) return user;

      const modifier = {
        $set: {
          lastBillingAddress,
          updated: new Date(),
        },
      };
      const profile = user.profile || {};
      const isGuest = !!user.guest;

      if (!profile.displayName || isGuest) {
        modifier.$set['profile.displayName'] = [
          lastBillingAddress.firstName,
          lastBillingAddress.lastName,
        ]
          .filter(Boolean)
          .join(' ');
      }

      const updatedUser = await Users.findOneAndUpdate(generateDbFilterById(_id), modifier, {
        returnDocument: 'after',
      });

      if (!updatedUser) return null;
      await emit('USER_UPDATE_BILLING_ADDRESS', {
        user: removeConfidentialServiceHashes(updatedUser),
      });
      return updatedUser;
    },

    updateLastContact: async (_id: string, lastContact: Contact) => {
      const userFilter = generateDbFilterById(_id);
      const user = await Users.findOne(userFilter, {});
      if (!user) return null;
      const profile = user.profile || {};
      const isGuest = !!user.guest;

      const defaultCountry =
        user.lastBillingAddress?.countryCode ||
        profile.address?.countryCode ||
        user.lastLogin?.countryCode;
      const normalizedContact = lastContact?.telNumber
        ? {
            ...lastContact,
            telNumber:
              normalizePhoneNumber(lastContact.telNumber, defaultCountry) || lastContact.telNumber,
          }
        : lastContact;

      const modifier = {
        $set: {
          updated: new Date(),
          lastContact: normalizedContact,
        },
      };

      if ((!profile.phoneMobile || isGuest) && normalizedContact.telNumber) {
        // Backport the contact phone number to the user profile
        modifier.$set['profile.phoneMobile'] = normalizedContact.telNumber;
      }

      const updatedUser = await Users.findOneAndUpdate(userFilter, modifier, {
        returnDocument: 'after',
      });

      if (!updatedUser) return null;
      await emit('USER_UPDATE_LAST_CONTACT', {
        user: removeConfidentialServiceHashes(user),
      });
      return updatedUser;
    },

    updateRoles: updateUserRoles,

    incrementTokenVersion: async (userId: string): Promise<{ tokenVersion: number } | null> => {
      const user = await Users.findOneAndUpdate(
        generateDbFilterById(userId),
        {
          $inc: { tokenVersion: 1 },
          $set: { updated: new Date() },
        },
        { returnDocument: 'after' },
      );
      if (!user) return null;
      return { tokenVersion: user.tokenVersion ?? 0 };
    },

    updateOidcLogoutAt: async (userId: string, date: Date): Promise<User | null> => {
      const user = await Users.findOneAndUpdate(
        generateDbFilterById(userId),
        {
          $set: {
            oidcLogoutAt: date,
            updated: new Date(),
          },
          $inc: { tokenVersion: 1 },
        },
        { returnDocument: 'after' },
      );
      return user;
    },

    updateTags: updateUserTags,

    updateUser: async (
      selector: mongodb.Filter<User>,
      modifier: mongodb.UpdateFilter<User>,
      updateOptions?: mongodb.FindOneAndUpdateOptions,
    ) => {
      const user = await Users.findOneAndUpdate(selector, modifier, {
        ...updateOptions,
        returnDocument: 'after',
      });
      if (!user) return null;
      await emit('USER_UPDATE', {
        user: removeConfidentialServiceHashes(user),
      });
      return user;
    },

    addPushSubscription: async (
      userId: string,
      subscription: any,
      subscriptionOptions?: {
        userAgent: string;
        unsubscribeFromOtherUsers: boolean;
      },
    ): Promise<void> => {
      const p256dh = subscription?.keys?.p256dh;
      if (typeof p256dh !== 'string') {
        throw new Error('Push subscription needs a keys.p256dh string', {
          cause: 'PUSH_SUBSCRIPTION_INVALID',
        });
      }

      const updateResult = await Users.updateOne(
        { _id: userId, 'pushSubscriptions.keys.p256dh': { $ne: p256dh } },
        {
          $push: {
            pushSubscriptions: {
              userAgent: subscriptionOptions?.userAgent,
              ...subscription,
            },
          },
        },
        {},
      );
      if (updateResult.modifiedCount === 1 && subscriptionOptions?.unsubscribeFromOtherUsers) {
        await Users.updateMany({ _id: { $ne: userId }, 'pushSubscriptions.keys.p256dh': p256dh }, {
          $pull: {
            pushSubscriptions: { 'keys.p256dh': p256dh },
          },
        } as mongodb.UpdateFilter<User>);
      }
    },

    removePushSubscription: async (userId: string, p256dh: string): Promise<void> => {
      await Users.updateOne(
        { _id: userId },
        {
          $pull: {
            pushSubscriptions: { 'keys.p256dh': p256dh },
          },
        } as mongodb.UpdateFilter<User>,
        {},
      );
    },
    existingTags: async (): Promise<string[]> => {
      const tags = (await Users.distinct('tags', {
        tags: { $exists: true },
        deleted: null as any,
      })) as string[];
      return tags.filter(Boolean).toSorted();
    },

    bulkUpdateTags: async (
      userIds: string[],
      { add = [], remove = [] }: { add?: string[]; remove?: string[] },
    ) => {
      const tagsToRemove = new Set(remove);
      return executeBulkOperation(userIds, async (userId) => {
        const user = await Users.findOne({ _id: userId, deleted: null as any }, {});
        if (!user) throw new Error('not-found');

        const tags = (user.tags || []).filter((tag) => !tagsToRemove.has(tag));
        for (const tag of add) {
          if (!tags.includes(tag)) tags.push(tag);
        }
        await updateUserTags(userId, tags);
      });
    },

    bulkUpdateRoles: async (userIds: string[], roles: string[]) =>
      executeBulkOperation(userIds, async (userId) => {
        const user = await Users.findOne(
          { _id: userId, deleted: null as any },
          { projection: { _id: 1 } },
        );
        if (!user) throw new Error('not-found');
        await updateUserRoles(userId, roles);
      }),
  };
};

export type UsersModule = Awaited<ReturnType<typeof configureUsersModule>>;
